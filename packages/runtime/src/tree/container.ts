import {
  LIMITS,
  ROOT_CONTAINER,
  type NodeId,
  type NodeProps,
  type SnapshotNode,
  type TreeOp
} from '@olibia-internal/protocol';
import { diffOf, type NodeEventFunction, type WireNode } from './wire';

// ── El árbol de una raíz, del lado de la app ────────────────────────────────
//
// React arma nodos sueltos mientras pinta y recién los cuelga al confirmar.
// Por eso un nodo solo existe para Olibia cuando queda colgado de la raíz
// («vivo»): ahí se mandan su creación y la de todo lo que trae colgado. Cada
// confirmación de React sale como un solo lote.

export interface LocalNode {
  readonly id: NodeId;
  readonly type: string;
  readonly container: TreeContainer;
  props: NodeProps;
  events: string[];
  handlers: Map<string, NodeEventFunction>;
  children: LocalNode[];
  /** El nodo del que cuelga; `null` si cuelga de la raíz o de nada. */
  parent: LocalNode | null;
  /** Cuelga directo de la raíz. */
  atRoot: boolean;
  /** React lo ocultó (un Suspense que volvió a esperar). */
  hidden: boolean;
  /** Existe en el árbol que tiene Olibia. */
  live: boolean;
  /** Es un texto suelto, no un componente. */
  readonly isText: boolean;
}

export interface TreeSink {
  commit(root: string, seq: number, ops: TreeOp[]): void;
  snapshot(root: string, seq: number, nodes: SnapshotNode[]): void;
}

export interface TreeContainerOptions {
  /** Cambios que se guardan con la raíz oculta antes de pasar a una foto al volver. */
  hiddenBufferOps: number;
  /** Avisa a quien programa de algo que no pudo viajar. */
  report: (message: string) => void;
}

export class TreeContainer {
  readonly rootId: string;
  /** Los nodos vivos, para encontrar la función de un evento. */
  readonly nodes = new Map<NodeId, LocalNode>();
  private children: LocalNode[] = [];
  private nextId = 1;
  private ops: TreeOp[] = [];
  private seq = 0;
  private visible = true;
  private buffer: TreeOp[] = [];
  private overflowed = false;
  private closed = false;
  private started = false;

  constructor(
    rootId: string,
    private readonly sink: TreeSink,
    private readonly options: TreeContainerOptions
  ) {
    this.rootId = rootId;
  }

  /** Avisa a quien programa de algo que no pudo viajar. */
  report(message: string): void {
    this.options.report(message);
  }

  createNode(type: string, wire: WireNode, isText = false): LocalNode {
    return {
      id: this.nextId++,
      type,
      container: this,
      props: wire.props,
      events: wire.events,
      handlers: wire.handlers,
      children: [],
      parent: null,
      atRoot: false,
      hidden: false,
      live: false,
      isText
    };
  }

  /** Cuelga un hijo de un nodo que todavía no está en el árbol: no viaja nada. */
  appendInitial(parent: LocalNode, child: LocalNode): void {
    child.parent = parent;
    parent.children.push(child);
  }

  /** Cuelga (o mueve) un hijo. `parent` en `null` es la raíz. */
  attach(parent: LocalNode | null, child: LocalNode, before: LocalNode | null): void {
    this.unlink(child);
    const siblings = parent ? parent.children : this.children;
    const at = before ? siblings.indexOf(before) : -1;
    if (at === -1) siblings.push(child);
    else siblings.splice(at, 0, child);
    child.parent = parent;
    child.atRoot = parent === null;
    this.reveal(child);
  }

  detach(child: LocalNode): void {
    this.unlink(child);
  }

  update(node: LocalNode, wire: WireNode): void {
    const diff = diffOf(node, wire);
    node.props = wire.props;
    node.events = wire.events;
    // La función vigente se guarda siempre: cambiarla no manda nada.
    node.handlers = wire.handlers;
    if (diff && node.live) this.ops.push(['u', node.id, diff.set, diff.unset, diff.events]);
  }

  hide(node: LocalNode): void {
    if (node.hidden) return;
    node.hidden = true;
    if (node.live) {
      this.ops.push(['r', this.parentIdOf(node), node.id]);
      this.markDead(node);
    }
  }

  unhide(node: LocalNode): void {
    if (!node.hidden) return;
    node.hidden = false;
    this.reveal(node);
  }

  clear(): void {
    for (const child of [...this.children]) this.unlink(child);
  }

  /** Cierra el lote de esta confirmación de React. */
  flush(): void {
    // El primer lote sale siempre, aunque esté vacío: así Olibia sabe que la
    // raíz ya pintó (y que no pintó nada).
    if (this.ops.length === 0 && this.started) return;
    this.started = true;
    const ops = this.ops;
    this.ops = [];
    if (this.closed) return;
    if (this.visible) {
      this.send(ops);
      return;
    }
    // Oculta: los cambios esperan. Pasado el tope, al volver va una foto.
    if (this.overflowed) return;
    if (this.buffer.length + ops.length > this.options.hiddenBufferOps) {
      this.buffer = [];
      this.overflowed = true;
      return;
    }
    this.buffer.push(...ops);
  }

  setVisible(visible: boolean): void {
    if (this.closed || visible === this.visible) return;
    this.visible = visible;
    if (!visible) return;
    if (this.overflowed) {
      this.sendSnapshot();
    } else if (this.buffer.length > 0) {
      const ops = this.buffer;
      this.buffer = [];
      this.send(ops);
    }
    this.overflowed = false;
  }

  get isVisible(): boolean {
    return this.visible;
  }

  /** Manda el árbol completo: lo pide Olibia cuando se le perdió un lote. */
  resync(): void {
    if (this.closed) return;
    this.buffer = [];
    this.overflowed = false;
    this.sendSnapshot();
  }

  /** Desde acá no sale nada más de esta raíz. */
  close(): void {
    this.closed = true;
    this.ops = [];
    this.buffer = [];
    this.nodes.clear();
  }

  snapshot(): SnapshotNode[] {
    const visit = (node: LocalNode): SnapshotNode => ({
      id: node.id,
      type: node.type,
      props: node.props,
      events: [...node.events],
      children: node.children.filter(child => !child.hidden).map(visit)
    });
    return this.children.filter(child => !child.hidden).map(visit);
  }

  private send(ops: TreeOp[]): void {
    // Un lote que pasa el tope del protocolo se rechazaría entero: va la foto.
    if (ops.length > LIMITS.opsPerCommit) {
      this.sendSnapshot();
      return;
    }
    this.seq += 1;
    this.sink.commit(this.rootId, this.seq, ops);
  }

  private sendSnapshot(): void {
    this.seq += 1;
    this.sink.snapshot(this.rootId, this.seq, this.snapshot());
  }

  private parentIdOf(node: LocalNode): NodeId {
    return node.parent ? node.parent.id : ROOT_CONTAINER;
  }

  private isAttached(node: LocalNode): boolean {
    return node.parent ? node.parent.live : node.atRoot;
  }

  /** Si el nodo quedó colgado de algo vivo y no está oculto, lo crea del otro lado. */
  private reveal(node: LocalNode): void {
    if (node.live || node.hidden || !this.isAttached(node)) return;
    this.create(node);
    const siblings = node.parent ? node.parent.children : this.children;
    const next = siblings.slice(siblings.indexOf(node) + 1).find(sibling => sibling.live);
    const parentId = this.parentIdOf(node);
    this.ops.push(next ? ['i', parentId, node.id, next.id] : ['a', parentId, node.id]);
  }

  /** Crea el nodo y todo lo que cuelga de él, de arriba hacia abajo. */
  private create(node: LocalNode): void {
    this.ops.push(['c', node.id, node.type, node.props, [...node.events]]);
    node.live = true;
    this.nodes.set(node.id, node);
    for (const child of node.children) {
      if (child.hidden) continue;
      this.create(child);
      this.ops.push(['a', node.id, child.id]);
    }
  }

  private unlink(node: LocalNode): void {
    const siblings = node.parent ? node.parent.children : node.atRoot ? this.children : null;
    if (!siblings) return;
    const at = siblings.indexOf(node);
    if (at !== -1) siblings.splice(at, 1);
    if (node.live) {
      this.ops.push(['r', this.parentIdOf(node), node.id]);
      this.markDead(node);
    }
    node.parent = null;
    node.atRoot = false;
  }

  private markDead(node: LocalNode): void {
    node.live = false;
    this.nodes.delete(node.id);
    for (const child of node.children) this.markDead(child);
  }
}
