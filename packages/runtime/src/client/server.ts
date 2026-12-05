import { LIMITS, type JsonValue } from '@olibia-internal/protocol';
import type { RuntimeCore } from '../core';

// ── Salir de Olibia: llamadas firmadas y funciones de servidor ──────────────
//
// El código de la app no tiene red. Sale por Olibia, de dos maneras:
// `fetch` a un host declarado (Olibia valida el destino y firma el pedido) y
// las funciones de `*.server.ts`. Las dos dependen del backend: mientras no
// exista, una app subida recibe `unavailable` o `server_functions_unavailable`.
// Con `olibia dev` corren en la máquina de quien programa.

export interface FetchOptions {
  /** Por defecto, `GET`. */
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  headers?: Record<string, string>;
  /** El cuerpo, como JSON. */
  body?: JsonValue;
  /** La clave de una conexión de `olibia.config.ts`: Olibia agrega su credencial. */
  connection?: string;
  timeoutMs?: number;
}

export interface FetchResponse {
  status: number;
  /** Si el estado está entre 200 y 299. */
  ok: boolean;
  body: JsonValue;
}

/** Lo que tarda de más el puente frente al tope que se le pide a Olibia. */
const BRIDGE_MARGIN_MS = 1000;

export const createServer = (core: RuntimeCore) => {
  const { bridge } = core;

  /**
   * Un pedido a un host declarado en `permittedHosts.fetch`. Olibia lo firma
   * y agrega un token corto de quien mira.
   */
  const signedFetch = async (url: string, options: FetchOptions = {}): Promise<FetchResponse> => {
    const response = await bridge.request(
      'fetch.signed',
      {
        url,
        ...(options.method ? { method: options.method } : {}),
        ...(options.headers ? { headers: options.headers } : {}),
        ...(options.body !== undefined ? { body: options.body } : {}),
        ...(options.connection ? { connection: options.connection } : {}),
        ...(options.timeoutMs ? { timeoutMs: options.timeoutMs } : {})
      },
      { timeoutMs: (options.timeoutMs ?? LIMITS.requestTimeoutMs) + BRIDGE_MARGIN_MS }
    );
    return { status: response.status, ok: response.status >= 200 && response.status < 300, body: response.body };
  };

  /**
   * Llama una función de servidor por su archivo. No se usa a mano: el CLI
   * reemplaza cada importación de un `*.server.ts` por una llamada a esta.
   */
  const callServerFunction = async (fn: string, args: readonly JsonValue[] = []): Promise<JsonValue> => {
    const response = await bridge.request('server.call', { fn, args: [...args] });
    return response.result;
  };

  return { signedFetch, callServerFunction };
};
