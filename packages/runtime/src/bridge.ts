import {
  LIMITS,
  errorResponse,
  eventOf,
  okResponse,
  parseHostMessage,
  requestOf,
  sanitizeJson,
  type AppEventName,
  type AppEventPayloads,
  type AppRequestName,
  type AppRequestPayloads,
  type AppResponsePayloads,
  type ErrorCode,
  type HostEventName,
  type HostEventPayloads,
  type HostRequestName,
  type HostRequestPayloads
} from '@olibia-internal/protocol';
import { OlibiaError, codeOf, errorOf, isOlibiaError } from './shared/errors';

// ── El puente, del lado de la app ───────────────────────────────────────────
//
// Empareja cada pedido con su respuesta por un id, vence los pedidos que
// Olibia no contesta y reparte lo que llega. No sabe de React ni de árboles.

/** Lo mínimo de un `MessagePort`: sirve el del navegador y el de Node. */
export interface PortLike {
  postMessage(message: unknown): void;
  onmessage: ((event: { data: unknown }) => void) | null;
  close(): void;
}

export type HostEventHandlers = {
  [M in HostEventName]: (payload: HostEventPayloads[M]) => void;
};

export type HostRequestHandlers = {
  [M in HostRequestName]: (payload: HostRequestPayloads[M]) => Promise<void>;
};

export interface BridgeOptions {
  events: HostEventHandlers;
  requests: HostRequestHandlers;
  /** Cuánto espera una respuesta, en milisegundos. Por defecto, el tope del protocolo. */
  requestTimeoutMs?: number;
}

export interface RequestOptions {
  /** `null`: sin vencimiento (espera a la persona). */
  timeoutMs?: number | null;
}

interface Pending {
  resolve: (payload: unknown) => void;
  reject: (error: OlibiaError) => void;
  timer: ReturnType<typeof setTimeout> | null;
}

// Estos pedidos esperan a que la persona decida: no vencen.
const WAITS_FOR_PERSON: ReadonlySet<AppRequestName> = new Set(['ui.confirm', 'ui.alert']);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export class Bridge {
  private readonly pending = new Map<string, Pending>();
  private readonly timeoutMs: number;
  private nextId = 1;
  private disposed = false;

  constructor(
    private readonly port: PortLike,
    private readonly options: BridgeOptions
  ) {
    this.timeoutMs = options.requestTimeoutMs ?? LIMITS.requestTimeoutMs;
    port.onmessage = event => this.receive(event.data);
  }

  /** Un aviso a Olibia: no espera respuesta. */
  emit<M extends AppEventName>(name: M, payload: AppEventPayloads[M]): void {
    if (this.disposed) return;
    this.port.postMessage(eventOf(name, payload));
  }

  /** Un pedido a Olibia. Falla con un `OlibiaError` que lleva el código de la respuesta. */
  request<M extends AppRequestName>(
    name: M,
    payload: AppRequestPayloads[M],
    options: RequestOptions = {}
  ): Promise<AppResponsePayloads[M]> {
    if (this.disposed) return Promise.reject(new OlibiaError('cancelled'));
    if (this.pending.size >= LIMITS.pendingRequests) return Promise.reject(new OlibiaError('rate_limited'));
    // Solo cruza JSON: una función o una fecha en la carga es un error de quien programa.
    const clean = sanitizeJson(payload);
    if (clean === undefined) {
      return Promise.reject(new OlibiaError('invalid', `\`${name}\` solo acepta valores JSON.`));
    }
    const id = `q${this.nextId++}`;
    const timeoutMs =
      options.timeoutMs !== undefined ? options.timeoutMs : WAITS_FOR_PERSON.has(name) ? null : this.timeoutMs;
    return new Promise<AppResponsePayloads[M]>((resolve, reject) => {
      const timer =
        timeoutMs === null
          ? null
          : setTimeout(() => {
              this.pending.delete(id);
              reject(new OlibiaError('timeout'));
            }, timeoutMs);
      this.pending.set(id, {
        resolve: value => resolve(value as AppResponsePayloads[M]),
        reject,
        timer
      });
      this.port.postMessage(requestOf(id, name, clean));
    });
  }

  /** Cierra el puente: lo que estaba pendiente falla con `cancelled`. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const entry of this.pending.values()) {
      if (entry.timer !== null) clearTimeout(entry.timer);
      entry.reject(new OlibiaError('cancelled'));
    }
    this.pending.clear();
    this.port.onmessage = null;
    this.port.close();
  }

  private receive(data: unknown): void {
    if (this.disposed) return;
    const message = parseHostMessage(data);
    // Un mensaje que no es del protocolo se ignora.
    if (!message) return;
    if (message.t === 'res') {
      const entry = this.pending.get(message.id);
      if (!entry) return;
      this.pending.delete(message.id);
      if (entry.timer !== null) clearTimeout(entry.timer);
      if (message.ok) entry.resolve(message.p ?? {});
      else entry.reject(errorOf(message.e));
      return;
    }
    const payload: Record<string, unknown> = isRecord(message.p) ? message.p : {};
    if (message.t === 'evt') {
      const handler = this.options.events[message.m] as (payload: Record<string, unknown>) => void;
      try {
        handler(payload);
      } catch (error) {
        this.report(error);
      }
      return;
    }
    const handler = this.options.requests[message.m] as (payload: Record<string, unknown>) => Promise<void>;
    const { id } = message;
    let result: Promise<void>;
    try {
      result = handler(payload);
    } catch (error) {
      result = Promise.reject(error);
    }
    result.then(
      () => this.respond(id, null),
      (error: unknown) => {
        this.report(error);
        this.respond(id, codeOf(error));
      }
    );
  }

  private respond(id: string, error: ErrorCode | null): void {
    if (this.disposed) return;
    this.port.postMessage(error === null ? okResponse(id, {}) : errorResponse(id, error));
  }

  private report(error: unknown): void {
    // Un error con código ya dice qué pasó, y el código viaja en la respuesta.
    // Lo inesperado queda en la consola de la app; a Olibia va solo `internal`.
    if (!isOlibiaError(error)) console.error(error);
  }
}
