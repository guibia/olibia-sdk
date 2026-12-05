import { LIMITS } from './limits';
import { PROTOCOL_VERSION } from './version';

// ── El sobre del puente ─────────────────────────────────────────────────────
//
// La app (dentro de su Worker) y Olibia se hablan por un `MessagePort`, con
// un protocolo versionado. Hay tres clases de mensaje: aviso (`evt`), pedido
// (`req`, espera respuesta) y respuesta (`res`).

/** Avisos de la app a Olibia. */
export const APP_EVENTS = [
  'ready',
  'tree.commit',
  'tree.snapshot',
  'root.error',
  'log',
  'pong'
] as const;

/** Pedidos de la app a Olibia. */
export const APP_REQUESTS = [
  'ui.toast',
  'ui.confirm',
  'ui.alert',
  'ui.navigate',
  'dialog.open',
  'dialog.close',
  'data.query',
  'data.get',
  'data.aggregate',
  'data.update',
  'data.create',
  'data.refresh',
  'action.run',
  'server.call',
  'fetch.signed',
  'settings.get',
  'settings.set'
] as const;

/** Avisos de Olibia a la app. */
export const HOST_EVENTS = [
  'root.open',
  'root.context',
  'root.visibility',
  'root.close',
  'dialog.closed',
  'tree.resync',
  'env',
  'ping',
  'dispose'
] as const;

/** Pedidos de Olibia a la app: se cierran cuando la promesa de la app se cierra. */
export const HOST_REQUESTS = ['invoke.start', 'event.dispatch'] as const;

export type AppEventName = (typeof APP_EVENTS)[number];
export type AppRequestName = (typeof APP_REQUESTS)[number];
export type HostEventName = (typeof HOST_EVENTS)[number];
export type HostRequestName = (typeof HOST_REQUESTS)[number];

/** Códigos de error que cruzan el puente. Nunca viaja el texto crudo del backend. */
export const ERROR_CODES = [
  'invalid',
  'forbidden',
  'scope_missing',
  'host_not_permitted',
  'not_found',
  'timeout',
  'cancelled',
  'rate_limited',
  'unavailable',
  'server_functions_unavailable',
  'internal'
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export interface EventEnvelope<M extends string = string> {
  v: typeof PROTOCOL_VERSION;
  t: 'evt';
  m: M;
  p?: unknown;
}

export interface RequestEnvelope<M extends string = string> {
  v: typeof PROTOCOL_VERSION;
  t: 'req';
  /** Lo pone quien pide, para emparejar la respuesta. */
  id: string;
  m: M;
  p?: unknown;
}

export type ResponseEnvelope =
  | { v: typeof PROTOCOL_VERSION; t: 'res'; id: string; ok: true; p?: unknown }
  | { v: typeof PROTOCOL_VERSION; t: 'res'; id: string; ok: false; e: ErrorCode };

/** Lo que la app le puede mandar a Olibia. */
export type AppMessage =
  | EventEnvelope<AppEventName>
  | RequestEnvelope<AppRequestName>
  | ResponseEnvelope;

/** Lo que Olibia le puede mandar a la app. */
export type HostMessage =
  | EventEnvelope<HostEventName>
  | RequestEnvelope<HostRequestName>
  | ResponseEnvelope;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isRequestId = (value: unknown): value is string =>
  typeof value === 'string' && value !== '' && value.length <= LIMITS.requestIdLength;

const includes = <T extends string>(list: readonly T[], value: unknown): value is T =>
  typeof value === 'string' && (list as readonly string[]).includes(value);

const parseResponse = (data: Record<string, unknown>): ResponseEnvelope | null => {
  if (!isRequestId(data.id)) return null;
  if (data.ok === true) {
    return {
      v: PROTOCOL_VERSION,
      t: 'res',
      id: data.id,
      ok: true,
      ...(data.p === undefined ? {} : { p: data.p })
    };
  }
  if (data.ok === false) {
    // Un código desconocido no rompe: se lee como error interno.
    const code = includes(ERROR_CODES, data.e) ? data.e : 'internal';
    return { v: PROTOCOL_VERSION, t: 'res', id: data.id, ok: false, e: code };
  }
  return null;
};

const parseWith = <E extends string, R extends string>(
  data: unknown,
  events: readonly E[],
  requests: readonly R[]
): EventEnvelope<E> | RequestEnvelope<R> | ResponseEnvelope | null => {
  if (!isRecord(data) || data.v !== PROTOCOL_VERSION) return null;
  if (data.t === 'res') return parseResponse(data);
  if (data.t === 'evt') {
    if (!includes(events, data.m)) return null;
    return { v: PROTOCOL_VERSION, t: 'evt', m: data.m, ...(data.p === undefined ? {} : { p: data.p }) };
  }
  if (data.t === 'req') {
    if (!isRequestId(data.id) || !includes(requests, data.m)) return null;
    return {
      v: PROTOCOL_VERSION,
      t: 'req',
      id: data.id,
      m: data.m,
      ...(data.p === undefined ? {} : { p: data.p })
    };
  }
  return null;
};

/**
 * El mensaje de una app, si tiene la forma del protocolo; `null` si no. La
 * carga (`p`) sale tal como llegó: cada método la valida antes de usarla.
 */
export const parseAppMessage = (data: unknown): AppMessage | null =>
  parseWith(data, APP_EVENTS, APP_REQUESTS);

/** El mensaje de Olibia, si tiene la forma del protocolo; `null` si no. */
export const parseHostMessage = (data: unknown): HostMessage | null =>
  parseWith(data, HOST_EVENTS, HOST_REQUESTS);

export const eventOf = <M extends string>(m: M, p?: unknown): EventEnvelope<M> => ({
  v: PROTOCOL_VERSION,
  t: 'evt',
  m,
  ...(p === undefined ? {} : { p })
});

export const requestOf = <M extends string>(id: string, m: M, p?: unknown): RequestEnvelope<M> => ({
  v: PROTOCOL_VERSION,
  t: 'req',
  id,
  m,
  ...(p === undefined ? {} : { p })
});

export const okResponse = (id: string, p?: unknown): ResponseEnvelope => ({
  v: PROTOCOL_VERSION,
  t: 'res',
  id,
  ok: true,
  ...(p === undefined ? {} : { p })
});

export const errorResponse = (id: string, e: ErrorCode): ResponseEnvelope => ({
  v: PROTOCOL_VERSION,
  t: 'res',
  id,
  ok: false,
  e
});

/** El saludo: el único mensaje que viaja por `window` antes de que exista el puerto. */
export const HANDSHAKE_TYPE = 'olibia.app.hello';

export interface Handshake {
  type: typeof HANDSHAKE_TYPE;
  v: typeof PROTOCOL_VERSION;
}

export const isHandshake = (data: unknown): data is Handshake =>
  isRecord(data) && data.type === HANDSHAKE_TYPE && data.v === PROTOCOL_VERSION;
