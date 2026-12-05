import { LIMITS } from './limits';
import { sanitizeRecord, type JsonValue } from './sanitize';

// ── El árbol remoto ─────────────────────────────────────────────────────────
//
// La app describe su interfaz como un árbol de nodos. El reconciliador manda
// un lote de cambios por cada actualización de React y Olibia lo aplica
// entero o no lo aplica. Los eventos se nombran por nodo: no viajan funciones
// ni identificadores de funciones.

export type NodeId = number;

/** El padre de los nodos de primer nivel de una raíz. */
export const ROOT_CONTAINER: NodeId = 0;

export type NodeProps = Record<string, JsonValue>;

export type TreeOp =
  /** Crear: id, tipo, propiedades y los eventos que escucha. */
  | ['c', NodeId, string, NodeProps, string[]]
  /** Agregar al final de un padre. */
  | ['a', NodeId, NodeId]
  /** Insertar en un padre, antes de otro hijo. */
  | ['i', NodeId, NodeId, NodeId]
  /** Quitar de un padre (y con él, todo lo que cuelga). */
  | ['r', NodeId, NodeId]
  /** Actualizar: propiedades que cambian, claves que se van y eventos (`null`: sin cambio). */
  | ['u', NodeId, NodeProps, string[], string[] | null];

export interface RemoteNode {
  id: NodeId;
  type: string;
  props: NodeProps;
  events: readonly string[];
  children: readonly NodeId[];
  parent: NodeId | null;
}

export interface RemoteTree {
  nodes: ReadonlyMap<NodeId, RemoteNode>;
  /** Los hijos del contenedor raíz, en orden. */
  children: readonly NodeId[];
  /** El último lote aplicado. */
  seq: number;
}

export const EMPTY_TREE: RemoteTree = { nodes: new Map(), children: [], seq: 0 };

const MAX_TYPE_LENGTH = 64;
const MAX_EVENT_NAME_LENGTH = 40;
const MAX_EVENTS_PER_NODE = 16;

const isNodeId = (value: unknown): value is NodeId =>
  typeof value === 'number' && Number.isInteger(value) && value > 0;

const isParentId = (value: unknown): value is NodeId => value === ROOT_CONTAINER || isNodeId(value);

const namesOf = (value: unknown, maxLength: number, maxItems: number): string[] | null => {
  if (!Array.isArray(value) || value.length > maxItems) return null;
  const names: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || item === '' || item.length > maxLength) return null;
    names.push(item);
  }
  return names;
};

const parseOp = (value: unknown): TreeOp | null => {
  if (!Array.isArray(value)) return null;
  const [kind, first, second, third, fourth] = value as unknown[];
  switch (kind) {
    case 'c': {
      if (!isNodeId(first)) return null;
      if (typeof second !== 'string' || second === '' || second.length > MAX_TYPE_LENGTH) return null;
      const props = sanitizeRecord(third ?? {});
      const events = namesOf(fourth ?? [], MAX_EVENT_NAME_LENGTH, MAX_EVENTS_PER_NODE);
      return props && events ? ['c', first, second, props, events] : null;
    }
    case 'a':
      return isParentId(first) && isNodeId(second) ? ['a', first, second] : null;
    case 'i':
      return isParentId(first) && isNodeId(second) && isNodeId(third)
        ? ['i', first, second, third]
        : null;
    case 'r':
      return isParentId(first) && isNodeId(second) ? ['r', first, second] : null;
    case 'u': {
      if (!isNodeId(first)) return null;
      const set = sanitizeRecord(second ?? {});
      const unset = namesOf(third ?? [], MAX_TYPE_LENGTH, LIMITS.valueEntries);
      const events =
        fourth === null || fourth === undefined
          ? null
          : namesOf(fourth, MAX_EVENT_NAME_LENGTH, MAX_EVENTS_PER_NODE);
      if (!set || !unset || (fourth !== null && fourth !== undefined && !events)) return null;
      return ['u', first, set, unset, events];
    }
    default:
      return null;
  }
};

/** Los cambios de un lote, validados; `null` si alguno no tiene la forma del protocolo. */
export const parseTreeOps = (value: unknown): TreeOp[] | null => {
  if (!Array.isArray(value) || value.length > LIMITS.opsPerCommit) return null;
  const ops: TreeOp[] = [];
  for (const item of value) {
    const op = parseOp(item);
    if (!op) return null;
    ops.push(op);
  }
  return ops;
};

export type TreeError =
  | 'sequence_gap'
  | 'duplicate_node'
  | 'unknown_node'
  | 'already_attached'
  | 'not_a_child'
  | 'cycle'
  | 'too_many_nodes'
  | 'too_many_children'
  | 'too_deep';

export type ApplyTreeResult =
  | { ok: true; tree: RemoteTree; changed: ReadonlySet<NodeId>; rootChanged: boolean }
  | { ok: false; error: TreeError };

interface Draft {
  nodes: Map<NodeId, RemoteNode>;
  children: NodeId[];
  changed: Set<NodeId>;
  rootChanged: boolean;
}

const childrenOf = (draft: Draft, parent: NodeId): readonly NodeId[] | null =>
  parent === ROOT_CONTAINER ? draft.children : (draft.nodes.get(parent)?.children ?? null);

const setChildren = (draft: Draft, parent: NodeId, children: NodeId[]): void => {
  if (parent === ROOT_CONTAINER) {
    draft.children = children;
    draft.rootChanged = true;
    return;
  }
  const node = draft.nodes.get(parent);
  if (!node) return;
  draft.nodes.set(parent, { ...node, children });
  draft.changed.add(parent);
};

const depthOf = (draft: Draft, parent: NodeId): number => {
  let depth = 1;
  let current: NodeId | null = parent;
  while (current !== null && current !== ROOT_CONTAINER) {
    depth += 1;
    if (depth > LIMITS.treeDepth) return depth;
    current = draft.nodes.get(current)?.parent ?? null;
  }
  return depth;
};

const isAncestor = (draft: Draft, candidate: NodeId, of: NodeId): boolean => {
  let current: NodeId | null = of;
  while (current !== null && current !== ROOT_CONTAINER) {
    if (current === candidate) return true;
    current = draft.nodes.get(current)?.parent ?? null;
  }
  return false;
};

const removeSubtree = (draft: Draft, id: NodeId): void => {
  const node = draft.nodes.get(id);
  if (!node) return;
  for (const child of node.children) removeSubtree(draft, child);
  draft.nodes.delete(id);
  draft.changed.delete(id);
};

const attach = (
  draft: Draft,
  parent: NodeId,
  id: NodeId,
  before: NodeId | null
): TreeError | null => {
  const node = draft.nodes.get(id);
  const siblings = childrenOf(draft, parent);
  if (!node || siblings === null) return 'unknown_node';
  if (node.parent !== null) return 'already_attached';
  if (parent !== ROOT_CONTAINER && isAncestor(draft, id, parent)) return 'cycle';
  if (siblings.length >= LIMITS.childrenPerNode) return 'too_many_children';
  if (depthOf(draft, parent) > LIMITS.treeDepth) return 'too_deep';
  const next = [...siblings];
  if (before === null) {
    next.push(id);
  } else {
    const at = next.indexOf(before);
    if (at === -1) return 'not_a_child';
    next.splice(at, 0, id);
  }
  setChildren(draft, parent, next);
  draft.nodes.set(id, { ...node, parent });
  draft.changed.add(id);
  return null;
};

const applyOp = (draft: Draft, op: TreeOp): TreeError | null => {
  switch (op[0]) {
    case 'c': {
      const [, id, type, props, events] = op;
      if (draft.nodes.has(id)) return 'duplicate_node';
      if (draft.nodes.size >= LIMITS.nodesPerRoot) return 'too_many_nodes';
      draft.nodes.set(id, { id, type, props, events, children: [], parent: null });
      draft.changed.add(id);
      return null;
    }
    case 'a':
      return attach(draft, op[1], op[2], null);
    case 'i':
      return attach(draft, op[1], op[2], op[3]);
    case 'r': {
      const [, parent, id] = op;
      const siblings = childrenOf(draft, parent);
      if (siblings === null) return 'unknown_node';
      if (!siblings.includes(id)) return 'not_a_child';
      setChildren(
        draft,
        parent,
        siblings.filter(child => child !== id)
      );
      removeSubtree(draft, id);
      return null;
    }
    case 'u': {
      const [, id, set, unset, events] = op;
      const node = draft.nodes.get(id);
      if (!node) return 'unknown_node';
      const props: NodeProps = { ...node.props, ...set };
      for (const key of unset) delete props[key];
      draft.nodes.set(id, { ...node, props, events: events ?? node.events });
      draft.changed.add(id);
      return null;
    }
  }
};

/**
 * Aplica un lote entero o no aplica nada. `seq` tiene que ser el siguiente
 * del árbol: un salto significa que se perdió un lote y hay que pedir el
 * árbol completo (`tree.resync`). Los nodos tocados salen con identidad
 * nueva, para que quien pinta repinte solo esos.
 */
export const applyTreeOps = (
  tree: RemoteTree,
  seq: number,
  ops: readonly TreeOp[]
): ApplyTreeResult => {
  if (seq !== tree.seq + 1) return { ok: false, error: 'sequence_gap' };
  const draft: Draft = {
    nodes: new Map(tree.nodes),
    children: [...tree.children],
    changed: new Set(),
    rootChanged: false
  };
  for (const op of ops) {
    const error = applyOp(draft, op);
    if (error) return { ok: false, error };
  }
  return {
    ok: true,
    tree: { nodes: draft.nodes, children: draft.children, seq },
    changed: draft.changed,
    rootChanged: draft.rootChanged
  };
};

/** Un nodo de una foto completa del árbol (`tree.snapshot`). */
export interface SnapshotNode {
  id: NodeId;
  type: string;
  props: NodeProps;
  events: string[];
  children: SnapshotNode[];
}

/** Los cambios que arman, desde cero, el árbol de una foto. */
export const opsOfSnapshot = (nodes: readonly SnapshotNode[]): TreeOp[] => {
  const ops: TreeOp[] = [];
  const visit = (node: SnapshotNode, parent: NodeId): void => {
    ops.push(['c', node.id, node.type, node.props, node.events]);
    for (const child of node.children) visit(child, node.id);
    ops.push(['a', parent, node.id]);
  };
  for (const node of nodes) visit(node, ROOT_CONTAINER);
  return ops;
};
