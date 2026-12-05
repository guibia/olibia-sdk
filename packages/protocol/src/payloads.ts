import type { AppContext, AppEnvironment, SurfaceRef } from './context';
import type { JsonValue } from './sanitize';
import type { SnapshotNode, TreeOp } from './tree';

// ── La carga de cada mensaje ────────────────────────────────────────────────
//
// Son solo tipos: el contrato que implementan el runtime (dentro del Worker)
// y el anfitrión (olibia-web). El anfitrión valida cada carga antes de usarla.

/** Un filtro con el vocabulario de las vistas de Olibia. */
export interface RecordFilter {
  /** El nombre interno de la propiedad (su slug). */
  field: string;
  operator: string;
  value?: JsonValue;
}

export interface RecordSort {
  field: string;
  dir: 'asc' | 'desc';
}

/**
 * Una consulta de registros. Es la misma forma para la que corre Olibia (va
 * como propiedad de un componente y las filas no cruzan a la app) y para la
 * que pide la app con un hook.
 */
export interface RecordsQuerySpec {
  object: string;
  filters?: RecordFilter[];
  filterMatch?: 'all' | 'any';
  sort?: RecordSort[];
  /** Texto libre, como el buscador de un listado. */
  search?: string;
  /** Las propiedades que se piden. La app recibe solo estas. */
  fields?: string[];
  limit?: number;
  page?: number;
  /** Los relacionados de un registro por una relación. */
  relatedTo?: { object: string; recordId: string; relation: string };
}

export interface AggregateSpec {
  object: string;
  filters?: RecordFilter[];
  filterMatch?: 'all' | 'any';
  groupBy?: { field: string; grain?: 'day' | 'week' | 'month' | 'quarter' | 'year' };
  measure: { type: 'count' | 'sum' | 'average' | 'min' | 'max'; field?: string };
}

export type RecordValues = Record<string, JsonValue>;

export interface RecordRow {
  id: string;
  values: RecordValues;
}

/** A dónde puede navegar una app. Las rutas y las URL las valida el anfitrión. */
export type Destination =
  | { kind: 'record'; object: string; recordId: string; tab?: string }
  | { kind: 'appPage'; slug: string }
  | { kind: 'appSettings' }
  | { kind: 'url'; url: string };

export type ToastVariant = 'neutral' | 'success' | 'warning' | 'error';
export type ConfirmVariant = 'primary' | 'destructive';
export type DialogSize = 'small' | 'medium' | 'large';

/** Quién abrió un diálogo o una confirmación: si se cierra, lo abierto se cancela. */
export type Owner = { root: string } | { invocation: string };

// ── De la app a Olibia: avisos ──────────────────────────────────────────────

export interface AppEventPayloads {
  ready: {
    protocol: number;
    runtime: string;
    react: string;
    /** La huella del catálogo con el que se compiló la app. */
    catalog: string;
    /** Los lugares que el código registró, como `record-tab:cobranza` o `page:resumen`. */
    surfaces: string[];
  };
  'tree.commit': { root: string; seq: number; ops: TreeOp[] };
  'tree.snapshot': { root: string; seq: number; nodes: SnapshotNode[] };
  'root.error': { root: string; code: 'render_error' | 'load_error'; message: string };
  log: { level: 'info' | 'warn' | 'error'; message: string };
  pong: { n: number };
}

// ── De la app a Olibia: pedidos y sus respuestas ────────────────────────────

export interface AppRequestPayloads {
  'ui.toast': { variant?: ToastVariant; title: string; text?: string };
  'ui.confirm': {
    owner: Owner;
    title: string;
    text?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    variant?: ConfirmVariant;
  };
  'ui.alert': { owner: Owner; title: string; text?: string; okLabel?: string };
  'ui.navigate': { to: Destination };
  'dialog.open': { dialog: string; owner: Owner; title: string; size?: DialogSize };
  'dialog.close': { dialog: string };
  'data.query': { query: RecordsQuerySpec };
  'data.get': { object: string; recordId: string; fields?: string[] };
  'data.aggregate': { aggregate: AggregateSpec };
  'data.update': { object: string; recordId: string; values: RecordValues };
  'data.create': { object: string; values: RecordValues };
  'data.refresh': { root?: string };
  'action.run': { key: string; input: RecordValues; dryRun?: boolean };
  'server.call': { fn: string; args: JsonValue[] };
  'fetch.signed': {
    url: string;
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    headers?: Record<string, string>;
    body?: JsonValue;
    /** La clave de una conexión declarada en `olibia.config.ts`. */
    connection?: string;
    timeoutMs?: number;
  };
  'settings.get': Record<string, never>;
  'settings.set': { key: string; value: string | number | boolean | null };
}

export interface AppResponsePayloads {
  'ui.toast': Record<string, never>;
  'ui.confirm': { accepted: boolean };
  'ui.alert': Record<string, never>;
  'ui.navigate': Record<string, never>;
  'dialog.open': Record<string, never>;
  'dialog.close': Record<string, never>;
  'data.query': { rows: RecordRow[]; total: number | null; page: number; pageSize: number };
  'data.get': { record: RecordRow | null };
  'data.aggregate': { points: { key: string; label: string; value: number }[]; total: number | null };
  'data.update': { record: RecordRow };
  'data.create': { record: RecordRow };
  'data.refresh': Record<string, never>;
  'action.run': { status: 'done' | 'dry_run'; result: JsonValue };
  'server.call': { result: JsonValue };
  'fetch.signed': { status: number; body: JsonValue };
  'settings.get': { values: Record<string, string | number | boolean | null> };
  'settings.set': Record<string, never>;
}

// ── De Olibia a la app ──────────────────────────────────────────────────────

export interface HostEventPayloads {
  'root.open': { root: string; surface: SurfaceRef; context: AppContext };
  'root.context': { root: string; context: AppContext };
  'root.visibility': { root: string; visible: boolean };
  'root.close': { root: string };
  'dialog.closed': { dialog: string };
  'tree.resync': { root: string };
  env: AppEnvironment;
  ping: { n: number };
  dispose: Record<string, never>;
}

export interface HostRequestPayloads {
  /** Corre el `onTrigger` de una acción. Se responde cuando su promesa termina. */
  'invoke.start': { invocation: string; extension: string; context: AppContext };
  /**
   * Un evento de un nodo (`onClick`, `onSubmit`…). La app busca la función
   * vigente de ese nodo: nunca viaja un identificador de función.
   */
  'event.dispatch': { root: string; node: number; name: string; payload?: JsonValue };
}

export interface HostResponsePayloads {
  'invoke.start': Record<string, never>;
  'event.dispatch': Record<string, never>;
}

/** El mensaje de arranque que el anfitrión manda por `window` junto con el puerto. */
export interface BootMessage {
  type: 'olibia.app.boot';
  /** De dónde carga el Worker el archivo del runtime. */
  runtimeUrl: string;
}

export const BOOT_TYPE = 'olibia.app.boot';

/** Lo primero que viaja por el puerto: el código de la app y su ambiente. */
export interface LoadMessage {
  type: 'olibia.app.load';
  /** El código del cliente (`client.js`). */
  bundle: ArrayBuffer;
  environment: AppEnvironment;
  dev: boolean;
}

export const LOAD_TYPE = 'olibia.app.load';
