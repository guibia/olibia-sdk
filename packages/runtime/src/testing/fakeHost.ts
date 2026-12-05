import {
  EMPTY_TREE,
  LIMITS,
  LOAD_TYPE,
  applyTreeOps,
  errorResponse,
  eventOf,
  okResponse,
  opsOfSnapshot,
  parseAppMessage,
  parseTreeOps,
  requestOf,
  type AppContext,
  type AppEnvironment,
  type AppEventPayloads,
  type AppMessage,
  type AppRequestName,
  type AppRequestPayloads,
  type AppResponsePayloads,
  type HostEventName,
  type HostEventPayloads,
  type HostRequestName,
  type HostRequestPayloads,
  type JsonValue,
  type NodeId,
  type NodeProps,
  type RecordValues,
  type RemoteTree,
  type SnapshotNode,
  type SurfaceRef
} from '@olibia-internal/protocol';
import { bootRuntime, type BootHandle } from '../boot';
import type { PortLike } from '../bridge';
import { portOf } from '../port';
import { OlibiaError, codeOf, errorOf } from '../shared/errors';
import type { AppRegistration } from '../shared/registry';

// ── Un Olibia de mentira ────────────────────────────────────────────────────
//
// Arranca el runtime en este mismo hilo, sobre un `MessageChannel` de verdad,
// y hace de anfitrión: abre lugares, aplica los cambios del árbol con el
// reductor del protocolo, dispara eventos y contesta los pedidos de la app.
// Lo usan las pruebas del runtime y `olibia/testing`.

type Stored = string | number | boolean | null;

/** Respuestas a los pedidos de la app. Lanzar un `OlibiaError` responde con su código. */
export type HostHandlers = {
  [M in AppRequestName]?: (
    payload: AppRequestPayloads[M]
  ) => AppResponsePayloads[M] | Promise<AppResponsePayloads[M]>;
};

export interface FakeHostOptions {
  /** La app: lo mismo que la entrada generada le pasa a `registerApp`. */
  app?: AppRegistration;
  /** O el código ya compilado de la app, como texto. */
  bundle?: string;
  /** Quién mira. Se mezcla con un contexto de prueba. */
  context?: Partial<AppContext>;
  environment?: AppEnvironment;
  dev?: boolean;
  handlers?: HostHandlers;
  /** Los ajustes guardados del espacio. */
  settings?: Record<string, Stored>;
  requestTimeoutMs?: number;
  hiddenBufferOps?: number;
  /** Cuánto espera `waitFor`, en milisegundos. Por defecto, 2000. */
  waitTimeoutMs?: number;
}

/** Un nodo del árbol tal como lo tiene el anfitrión, con sus hijos resueltos. */
export interface TreeNode {
  id: NodeId;
  type: string;
  props: NodeProps;
  events: readonly string[];
  children: TreeNode[];
}

export interface RecordedRequest<M extends AppRequestName = AppRequestName> {
  method: M;
  payload: AppRequestPayloads[M];
}

const BASE_CONTEXT: AppContext = {
  app: { id: 'app_test', slug: 'test-app', version: '1.0.0' },
  user: { id: 'user_test', name: 'Persona de prueba', email: 'persona@example.com', role: 'admin' },
  workspace: { id: 'workspace_test' },
  theme: 'light',
  locale: 'es',
  platform: 'web',
  dev: false
};

const DEFAULT_WAIT_MS = 2000;

const macrotask = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0));

const textsOf = (value: JsonValue | undefined, out: string[]): void => {
  if (typeof value === 'string') out.push(value);
  else if (typeof value === 'number') out.push(String(value));
  else if (Array.isArray(value)) value.forEach(item => textsOf(item, out));
  else if (typeof value === 'object' && value !== null) Object.values(value).forEach(item => textsOf(item, out));
};

/** Un lugar abierto, visto desde el anfitrión. */
export class FakeRoot {
  /** Los errores de pintado que avisó la app (`root.error`). */
  readonly errors: string[] = [];
  /** Los lotes que el reductor del protocolo rechazó. Tiene que quedar vacío. */
  readonly treeErrors: string[] = [];
  /** Cuántos lotes (`tree.commit`) llegaron. */
  commits = 0;
  /** Cuántas fotos (`tree.snapshot`) llegaron. */
  snapshots = 0;
  closed = false;
  private current: RemoteTree = EMPTY_TREE;

  constructor(
    private readonly host: FakeHost,
    readonly id: string,
    readonly surface: SurfaceRef,
    public context: AppContext
  ) {}

  /** El último lote aplicado. */
  get seq(): number {
    return this.current.seq;
  }

  /** El árbol completo, desde los nodos de primer nivel. */
  get tree(): TreeNode[] {
    const build = (id: NodeId): TreeNode[] => {
      const node = this.current.nodes.get(id);
      if (!node) return [];
      return [{ id: node.id, type: node.type, props: node.props, events: node.events, children: node.children.flatMap(build) }];
    };
    return this.current.children.flatMap(build);
  }

  /** Todos los nodos, en el orden en que se pintan. */
  get nodes(): TreeNode[] {
    const out: TreeNode[] = [];
    const visit = (node: TreeNode): void => {
      out.push(node);
      node.children.forEach(visit);
    };
    this.tree.forEach(visit);
    return out;
  }

  /** El árbol sin ids, para comparar o guardar como instantánea. */
  toJSON(): unknown[] {
    const strip = (node: TreeNode): unknown => ({
      type: node.type,
      props: node.props,
      ...(node.events.length > 0 ? { events: [...node.events] } : {}),
      ...(node.children.length > 0 ? { children: node.children.map(strip) } : {})
    });
    return this.tree.map(strip);
  }

  find(match: (node: TreeNode) => boolean): TreeNode | undefined {
    return this.nodes.find(match);
  }

  findAll(match: (node: TreeNode) => boolean): TreeNode[] {
    return this.nodes.filter(match);
  }

  /** El primer nodo de un tipo del catálogo, como `button` o `table`. */
  byType(type: string): TreeNode | undefined {
    return this.find(node => node.type === type);
  }

  allByType(type: string): TreeNode[] {
    return this.findAll(node => node.type === type);
  }

  /** El primer nodo que tiene ese texto en alguna de sus propiedades. */
  byText(text: string): TreeNode | undefined {
    return this.find(node => {
      const texts: string[] = [];
      textsOf(node.props, texts);
      return texts.includes(text);
    });
  }

  /** Todo el texto del árbol, en orden. */
  text(): string {
    const texts: string[] = [];
    this.nodes.forEach(node => textsOf(node.props, texts));
    return texts.join('\n');
  }

  /** Dispara un evento de un nodo, como lo haría Olibia. Termina cuando termina la función de la app. */
  async fire(node: TreeNode | NodeId, name: string, payload?: JsonValue): Promise<void> {
    const id = typeof node === 'number' ? node : node.id;
    await this.host.request('event.dispatch', {
      root: this.id,
      node: id,
      name,
      ...(payload !== undefined ? { payload } : {})
    });
  }

  click(node: TreeNode | NodeId): Promise<void> {
    return this.fire(node, 'onClick');
  }

  submit(node: TreeNode | NodeId, values: RecordValues): Promise<void> {
    return this.fire(node, 'onSubmit', { values });
  }

  change(node: TreeNode | NodeId, value: JsonValue): Promise<void> {
    return this.fire(node, 'onChange', { value });
  }

  rowClick(node: TreeNode | NodeId, row: { id: string; values?: RecordValues }): Promise<void> {
    return this.fire(node, 'onRowClick', { id: row.id, values: row.values ?? {} });
  }

  /** Cambia el contexto del lugar (por ejemplo, otro registro). */
  setContext(context: Partial<AppContext>): void {
    this.context = { ...this.context, ...context };
    this.host.send('root.context', { root: this.id, context: this.context });
  }

  setVisible(visible: boolean): void {
    this.host.send('root.visibility', { root: this.id, visible });
  }

  /** Pide el árbol completo, como hace Olibia cuando se le pierde un lote. */
  resync(): void {
    this.host.send('tree.resync', { root: this.id });
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.host.send('root.close', { root: this.id });
    this.host.forget(this);
  }

  /** Espera a que el árbol cumpla una condición. */
  waitFor<T>(check: (root: FakeRoot) => T | undefined | null | false, what?: string): Promise<T> {
    return this.host.waitFor(() => check(this), what);
  }

  /** @internal */
  applyCommit(seq: number, ops: unknown): void {
    this.commits += 1;
    const parsed = parseTreeOps(ops);
    if (!parsed) {
      this.treeErrors.push('invalid_ops');
      return;
    }
    const result = applyTreeOps(this.current, seq, parsed);
    if (result.ok) this.current = result.tree;
    else this.treeErrors.push(result.error);
  }

  /** @internal */
  applySnapshot(seq: number, nodes: SnapshotNode[]): void {
    this.snapshots += 1;
    const parsed = parseTreeOps(opsOfSnapshot(nodes));
    const result = parsed ? applyTreeOps(EMPTY_TREE, 1, parsed) : null;
    if (result?.ok) this.current = { ...result.tree, seq };
    else this.treeErrors.push(result && !result.ok ? result.error : 'invalid_snapshot');
  }
}

export class FakeHost {
  /** Todo lo que mandó la app, en orden. */
  readonly received: AppMessage[] = [];
  /** Todo lo que cruzó el puente, en orden y con quién lo mandó. */
  readonly transcript: { from: 'app' | 'host'; message: unknown }[] = [];
  /** Lo que llegó y no tiene la forma del protocolo. Tiene que quedar vacío. */
  readonly invalid: unknown[] = [];
  /** Los pedidos de la app, en orden. */
  readonly requests: RecordedRequest[] = [];
  /** Los errores de carga y los de una raíz que ya no está. */
  readonly errors: AppEventPayloads['root.error'][] = [];
  readonly logs: AppEventPayloads['log'][] = [];
  ready: AppEventPayloads['ready'] | null = null;

  private readonly roots = new Map<string, FakeRoot>();
  private readonly dialogRoots = new Map<string, FakeRoot>();
  private readonly pending = new Map<string, { resolve: () => void; reject: (error: OlibiaError) => void }>();
  private readonly pongs = new Map<number, () => void>();
  private readonly waiters = new Set<() => void>();
  private readonly settings: Record<string, Stored>;
  private readonly baseContext: AppContext;
  private readonly port: PortLike;
  private readonly boot: BootHandle;
  private nextRoot = 1;
  private nextRequest = 1;
  private nextPing = 1;
  private disposed = false;

  private constructor(private readonly options: FakeHostOptions) {
    const environment = options.environment ?? { theme: 'light', locale: 'es' };
    this.baseContext = { ...BASE_CONTEXT, ...environment, dev: options.dev === true, ...options.context };
    this.settings = { ...options.settings };

    const channel = new MessageChannel();
    this.port = portOf(channel.port1);
    this.port.onmessage = event => this.receive(event.data);

    const { app, bundle } = options;
    this.boot = bootRuntime(portOf(channel.port2), {
      evaluate: (bytes, sdk) => {
        if (app) sdk.shared.registerApp(app);
        // El código compilado se evalúa en el ámbito global, como en el Worker.
        else (0, eval)(new TextDecoder().decode(bytes));
      },
      ...(options.requestTimeoutMs !== undefined ? { requestTimeoutMs: options.requestTimeoutMs } : {}),
      ...(options.hiddenBufferOps !== undefined ? { hiddenBufferOps: options.hiddenBufferOps } : {})
    });

    const bytes = new TextEncoder().encode(bundle ?? '');
    const buffer = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(buffer).set(bytes);
    this.port.postMessage({ type: LOAD_TYPE, bundle: buffer, environment, dev: options.dev === true });
  }

  /** Arranca el runtime con una app y espera a que avise `ready` (o un error de carga). */
  static async start(options: FakeHostOptions = {}): Promise<FakeHost> {
    const host = new FakeHost(options);
    await host.waitFor(() => host.ready !== null || host.errors.length > 0, 'la app avisa que cargó');
    return host;
  }

  // ── Lugares ──

  /** Abre un lugar sin esperar a que pinte. */
  open(surface: SurfaceRef, context: Partial<AppContext> = {}): FakeRoot {
    const root = new FakeRoot(this, `r${this.nextRoot++}`, surface, { ...this.baseContext, ...context });
    this.roots.set(root.id, root);
    this.send('root.open', { root: root.id, surface, context: root.context });
    return root;
  }

  /** Abre una página y espera su primer pintado. */
  openPage(slug: string, context: Partial<AppContext> = {}): Promise<FakeRoot> {
    return this.painted(this.open({ kind: 'page', slug }, context));
  }

  /** Abre una pestaña o un widget y espera su primer pintado. */
  openExtension(id: string, context: Partial<AppContext> = {}): Promise<FakeRoot> {
    return this.painted(this.open({ kind: 'extension', id }, context));
  }

  /** Abre la página de ajustes y espera su primer pintado. */
  openSettings(context: Partial<AppContext> = {}): Promise<FakeRoot> {
    return this.painted(this.open({ kind: 'settings' }, context));
  }

  /** Corre una acción (su `onTrigger`). Termina cuando termina la función de la app. */
  invoke(extension: string, context: Partial<AppContext> = {}, invocation = `i${this.nextRequest}`): Promise<void> {
    return this.request('invoke.start', { invocation, extension, context: { ...this.baseContext, ...context } });
  }

  /** Los diálogos abiertos, del primero al último. */
  get dialogs(): FakeRoot[] {
    return [...this.dialogRoots.values()];
  }

  /** Espera a que la app abra un diálogo y lo pinte. */
  async nextDialog(): Promise<FakeRoot> {
    const dialog = await this.waitFor(() => this.dialogs.find(root => root.commits + root.snapshots > 0 || root.errors.length > 0), 'se abre un diálogo');
    return dialog;
  }

  /** Cierra un diálogo como si lo cerrara la persona. */
  closeDialog(root: FakeRoot): void {
    if (root.surface.kind !== 'dialog') return;
    const { dialog } = root.surface;
    if (!this.dialogRoots.delete(dialog)) return;
    this.send('dialog.closed', { dialog });
    root.close();
  }

  setEnvironment(environment: AppEnvironment): void {
    this.send('env', environment);
  }

  // ── Lo que la app pidió ──

  requestsOf<M extends AppRequestName>(method: M): AppRequestPayloads[M][] {
    return this.requests.filter(request => request.method === method).map(request => request.payload as AppRequestPayloads[M]);
  }

  get toasts(): AppRequestPayloads['ui.toast'][] {
    return this.requestsOf('ui.toast');
  }

  get navigations(): AppRequestPayloads['ui.navigate']['to'][] {
    return this.requestsOf('ui.navigate').map(request => request.to);
  }

  /** Los ajustes guardados, con lo que la app haya cambiado. */
  get storedSettings(): Readonly<Record<string, Stored>> {
    return this.settings;
  }

  // ── Esperas ──

  /** Espera a que se cumpla una condición. Se revisa cada vez que llega un mensaje de la app. */
  waitFor<T>(check: () => T | undefined | null | false, what = 'la condición'): Promise<T> {
    const first = check();
    if (first) return Promise.resolve(first);
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiters.delete(attempt);
        reject(new Error(`Se venció la espera: ${what}.`));
      }, this.options.waitTimeoutMs ?? DEFAULT_WAIT_MS);
      const attempt = (): void => {
        let value: T | undefined | null | false;
        try {
          value = check();
        } catch (error) {
          clearTimeout(timer);
          this.waiters.delete(attempt);
          reject(error instanceof Error ? error : new Error(String(error)));
          return;
        }
        if (!value) return;
        clearTimeout(timer);
        this.waiters.delete(attempt);
        resolve(value);
      };
      this.waiters.add(attempt);
    });
  }

  /** Manda un `ping` y espera el `pong`: todo lo que la app mandó antes ya llegó. */
  ping(): Promise<void> {
    const n = this.nextPing++;
    return new Promise<void>(resolve => {
      this.pongs.set(n, resolve);
      this.send('ping', { n });
    });
  }

  /** Deja que la app termine lo que tenía en curso. Para algo puntual, mejor `waitFor`. */
  async settle(): Promise<void> {
    for (let round = 0; round < 3; round += 1) {
      await this.ping();
      await macrotask();
    }
  }

  /** Cierra el runtime y el canal. */
  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    this.send('dispose', {}, true);
    await macrotask();
    this.boot.dispose();
    for (const entry of this.pending.values()) entry.reject(new OlibiaError('cancelled'));
    this.pending.clear();
    this.port.onmessage = null;
    this.port.close();
  }

  // ── El puente, del lado del anfitrión ──

  /** Un aviso a la app. */
  send<M extends HostEventName>(name: M, payload: HostEventPayloads[M], force = false): void {
    if (this.disposed && !force) return;
    this.post(eventOf(name, payload));
  }

  /** Un pedido a la app: termina cuando la app responde. */
  request<M extends HostRequestName>(name: M, payload: HostRequestPayloads[M]): Promise<void> {
    if (this.disposed) return Promise.reject(new OlibiaError('cancelled'));
    const id = `h${this.nextRequest++}`;
    return new Promise<void>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.post(requestOf(id, name, payload));
    });
  }

  /** @internal */
  forget(root: FakeRoot): void {
    this.roots.delete(root.id);
    if (root.surface.kind === 'dialog') this.dialogRoots.delete(root.surface.dialog);
  }

  private post(message: unknown): void {
    this.transcript.push({ from: 'host', message });
    this.port.postMessage(message);
  }

  private async painted(root: FakeRoot): Promise<FakeRoot> {
    await this.waitFor(() => root.commits + root.snapshots > 0 || root.errors.length > 0, 'el lugar pinta');
    return root;
  }

  private receive(data: unknown): void {
    const message = parseAppMessage(data);
    if (!message) {
      this.invalid.push(data);
    } else {
      this.received.push(message);
      this.transcript.push({ from: 'app', message });
      if (message.t === 'res') this.onResponse(message);
      else if (message.t === 'evt') this.onEvent(message.m, message.p);
      else void this.onRequest(message.id, message.m, message.p);
    }
    for (const waiter of [...this.waiters]) waiter();
  }

  private onResponse(message: Extract<AppMessage, { t: 'res' }>): void {
    const entry = this.pending.get(message.id);
    if (!entry) return;
    this.pending.delete(message.id);
    if (message.ok) entry.resolve();
    else entry.reject(errorOf(message.e));
  }

  private onEvent(name: Extract<AppMessage, { t: 'evt' }>['m'], payload: unknown): void {
    switch (name) {
      case 'ready':
        this.ready = payload as AppEventPayloads['ready'];
        return;
      case 'tree.commit': {
        const commit = payload as AppEventPayloads['tree.commit'];
        this.roots.get(commit.root)?.applyCommit(commit.seq, commit.ops);
        return;
      }
      case 'tree.snapshot': {
        const snapshot = payload as AppEventPayloads['tree.snapshot'];
        this.roots.get(snapshot.root)?.applySnapshot(snapshot.seq, snapshot.nodes);
        return;
      }
      case 'root.error': {
        const error = payload as AppEventPayloads['root.error'];
        const root = this.roots.get(error.root);
        if (root) root.errors.push(error.message);
        else this.errors.push(error);
        return;
      }
      case 'log':
        this.logs.push(payload as AppEventPayloads['log']);
        return;
      case 'pong': {
        const { n } = payload as AppEventPayloads['pong'];
        this.pongs.get(n)?.();
        this.pongs.delete(n);
        return;
      }
    }
  }

  private async onRequest(id: string, method: AppRequestName, payload: unknown): Promise<void> {
    this.requests.push({ method, payload } as RecordedRequest);
    try {
      const response = await this.answer(method, payload);
      if (!this.disposed) this.post(okResponse(id, response));
    } catch (error) {
      if (!this.disposed) this.post(errorResponse(id, codeOf(error)));
    }
    for (const waiter of [...this.waiters]) waiter();
  }

  private async answer(method: AppRequestName, payload: unknown): Promise<unknown> {
    const custom = this.options.handlers?.[method] as ((payload: unknown) => unknown) | undefined;
    switch (method) {
      case 'dialog.open': {
        const { dialog, owner } = payload as AppRequestPayloads['dialog.open'];
        if (this.dialogRoots.size >= LIMITS.stackedDialogs) throw new OlibiaError('rate_limited');
        if (custom) await custom(payload);
        // El diálogo se queda con el contexto del lugar que lo abrió.
        const ownerRoot = 'root' in owner ? this.roots.get(owner.root) : undefined;
        const root = new FakeRoot(this, `r${this.nextRoot++}`, { kind: 'dialog', dialog }, ownerRoot?.context ?? this.baseContext);
        this.roots.set(root.id, root);
        this.dialogRoots.set(dialog, root);
        // La raíz se abre después de responder, como en Olibia.
        queueMicrotask(() => this.send('root.open', { root: root.id, surface: root.surface, context: root.context }));
        return {};
      }
      case 'dialog.close': {
        const { dialog } = payload as AppRequestPayloads['dialog.close'];
        const root = this.dialogRoots.get(dialog);
        if (!root) throw new OlibiaError('not_found');
        queueMicrotask(() => this.closeDialog(root));
        return {};
      }
      case 'ui.confirm':
        return custom ? custom(payload) : { accepted: true };
      case 'ui.toast':
      case 'ui.alert':
      case 'ui.navigate':
      case 'data.refresh':
        return custom ? custom(payload) : {};
      case 'settings.get':
        return custom ? custom(payload) : { values: { ...this.settings } };
      case 'settings.set': {
        if (custom) return custom(payload);
        const { key, value } = payload as AppRequestPayloads['settings.set'];
        this.settings[key] = value;
        return {};
      }
      case 'server.call':
        if (custom) return custom(payload);
        throw new OlibiaError('server_functions_unavailable');
      default:
        // Datos, acciones y llamadas firmadas: sin una respuesta de prueba, no están.
        if (custom) return custom(payload);
        throw new OlibiaError('unavailable');
    }
  }
}
