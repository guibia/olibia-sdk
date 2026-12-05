import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { PACKAGE_FILES, PROTOCOL_VERSION, type ErrorCode, type JsonValue } from '@olibia-internal/protocol';
import { CliError, type Issue } from '../issues';
import { cliVersion } from '../project/sdk-info';
import type { SignedFetchOutcome } from './egress';
import { samePairingCode } from './pairing';

// ── El servidor de `olibia dev` ─────────────────────────────────────────────
//
// Lo consume Olibia en «Modo desarrollador». Su contrato está escrito en
// `packages/cli/DEV-SERVER.md`: si cambia acá, cambia allá.
//
// Escucha solo en esta máquina, y toda dirección lleva el código de
// emparejamiento en la ruta: `http://localhost:<puerto>/<código>/...`.

export const DEFAULT_DEV_PORT = 4747;
/** Cuántos puertos seguidos se prueban si el primero está ocupado. */
export const PORT_ATTEMPTS = 20;
/** El origen público de Olibia. Los demás se suman con `--origin`. */
export const DEFAULT_ORIGINS: readonly string[] = ['https://app.olibia.com'];
export const BUILD_ID_HEADER = 'X-Olibia-Build-Id';

const MAX_REQUEST_BYTES = 1536 * 1024;
const MAX_PORT = 65_535;
const HEARTBEAT_MS = 20_000;
const LOOPBACK_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

export interface DevBuildState {
  slug: string | null;
  version: string | null;
  /** Cambia cada vez que cambia lo que se sirve. `null` hasta la primera compilación buena. */
  buildId: string | null;
  /** Si la última compilación salió bien. Si no, se sigue sirviendo la anterior. */
  ok: boolean;
  issues: Issue[];
  manifestJson: string | null;
  client: Uint8Array | null;
}

export type ServerCallOutcome =
  | { ok: true; result: JsonValue; durationMs: number }
  | { ok: true; error: { name: string; message: string }; durationMs: number }
  | { ok: false; httpStatus: number; code: ErrorCode; detail: string; message: string };

export interface DevServerHandlers {
  state(): DevBuildState;
  /** `context` es lo que Olibia manda sobre quién disparó la función. */
  callServerFunction(fn: string, args: JsonValue[], context?: unknown): Promise<ServerCallOutcome>;
  signedFetch(payload: unknown): Promise<SignedFetchOutcome>;
}

export interface DevServerOptions {
  code: string;
  /** El puerto preferido. Si está ocupado y no es estricto, se prueban los siguientes. */
  port?: number;
  strictPort?: boolean;
  /** Orígenes de Olibia que pueden leer del servidor, además de los de esta máquina. */
  origins?: readonly string[];
  /** La dirección https de un túnel propio. */
  publicUrl?: string | null;
  /** Un origen que no está permitido intentó conectarse. */
  onRejectedOrigin?: (origin: string) => void;
}

export interface DevServer {
  port: number;
  /** `http://localhost:<puerto>`, o la dirección pública si hay túnel. */
  origin: string;
  /** La base de todas las direcciones: el origen más el código. */
  url: string;
  /** Avisa a quienes escuchan `events` que hay una compilación nueva. */
  publish(): void;
  close(): Promise<void>;
}

interface ErrorBody {
  code: ErrorCode;
  detail: string;
  message: string;
  issues?: Issue[];
}

const listen = (server: Server, port: number, host: string): Promise<void> =>
  new Promise((resolve, reject) => {
    const onError = (error: Error): void => {
      server.off('listening', onListening);
      reject(error);
    };
    const onListening = (): void => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });

const closeServer = (server: Server): Promise<void> =>
  new Promise(resolve => {
    if (!server.listening) {
      resolve();
      return;
    }
    server.close(() => resolve());
    server.closeAllConnections();
  });

const isAddressInUse = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'EADDRINUSE';

const readJsonBody = (request: IncomingMessage): Promise<{ ok: true; value: unknown } | { ok: false; tooLarge: boolean }> =>
  new Promise(resolve => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;
    const finish = (result: { ok: true; value: unknown } | { ok: false; tooLarge: boolean }): void => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    request.on('data', (chunk: Buffer) => {
      total += chunk.byteLength;
      if (total > MAX_REQUEST_BYTES) {
        finish({ ok: false, tooLarge: true });
        request.resume();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      try {
        finish({ ok: true, value: JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown });
      } catch {
        finish({ ok: false, tooLarge: false });
      }
    });
    request.on('error', () => finish({ ok: false, tooLarge: false }));
  });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const startDevServer = async (handlers: DevServerHandlers, options: DevServerOptions): Promise<DevServer> => {
  const allowedOrigins = new Set([...DEFAULT_ORIGINS, ...(options.origins ?? [])].map(origin => origin.replace(/\/+$/, '')));
  const publicUrl = options.publicUrl ? new URL(options.publicUrl) : null;
  const rejected = new Set<string>();
  const listeners = new Set<ServerResponse>();
  let port = options.port ?? DEFAULT_DEV_PORT;

  const originAllowed = (origin: string): boolean => allowedOrigins.has(origin) || LOOPBACK_ORIGIN.test(origin);

  /** Solo se atiende lo que llega pidiendo por esta máquina (o por el túnel): frena el reenlace de DNS. */
  const hostAllowed = (host: string | undefined): boolean => {
    if (!host) return false;
    if (publicUrl && host === publicUrl.host) return true;
    return [`localhost:${port}`, `127.0.0.1:${port}`, `[::1]:${port}`].includes(host);
  };

  const eventOf = (): string => {
    const state = handlers.state();
    return `event: build\ndata: ${JSON.stringify({ buildId: state.buildId, ok: state.ok, issues: state.issues })}\n\n`;
  };

  const handle = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    const [, code = '', ...rest] = url.pathname.split('/');
    const route = rest.join('/');
    const origin = request.headers.origin;

    const plain = (status: number): void => {
      response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end(status === 404 ? 'No existe.\n' : 'No permitido.\n');
    };

    // Sin el código correcto no hay nada: ni cabeceras de CORS ni pistas.
    if (!hostAllowed(request.headers.host)) return plain(403);
    if (code === '' || !samePairingCode(code, options.code)) return plain(404);
    if (origin !== undefined && !originAllowed(origin)) {
      if (!rejected.has(origin)) {
        rejected.add(origin);
        options.onRejectedOrigin?.(origin);
      }
      return plain(403);
    }

    const cors: Record<string, string> = origin
      ? {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Expose-Headers': BUILD_ID_HEADER,
          Vary: 'Origin'
        }
      : {};
    const state = handlers.state();
    const buildHeaders: Record<string, string> = state.buildId ? { [BUILD_ID_HEADER]: state.buildId } : {};

    const json = (status: number, body: unknown, extra: Record<string, string> = {}): void => {
      response.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...cors,
        ...extra
      });
      response.end(JSON.stringify(body));
    };
    const fail = (status: number, body: ErrorBody): void => json(status, body);

    if (request.method === 'OPTIONS') {
      response.writeHead(204, {
        ...cors,
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        // Chrome lo pide para dejar que una página https llame a esta máquina.
        'Access-Control-Allow-Private-Network': 'true',
        'Access-Control-Max-Age': '600'
      });
      response.end();
      return;
    }

    const notBuilt = (): void =>
      fail(503, {
        code: 'unavailable',
        detail: 'build_failed',
        message: 'La app todavía no compila. Los problemas están en `issues` y en la terminal de `olibia dev`.',
        issues: state.issues
      });

    if (request.method === 'GET') {
      switch (route) {
        case 'status':
          return json(
            200,
            {
              name: 'olibia-dev',
              cli: cliVersion(),
              protocol: PROTOCOL_VERSION,
              slug: state.slug,
              version: state.version,
              buildId: state.buildId,
              ok: state.ok,
              issues: state.issues
            },
            buildHeaders
          );
        case PACKAGE_FILES.manifest:
          if (state.manifestJson === null) return notBuilt();
          response.writeHead(200, {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            ...cors,
            ...buildHeaders
          });
          response.end(state.manifestJson);
          return;
        case PACKAGE_FILES.client:
          if (state.client === null) return notBuilt();
          response.writeHead(200, {
            'Content-Type': 'text/javascript; charset=utf-8',
            'Cache-Control': 'no-store',
            'Content-Length': String(state.client.byteLength),
            ...cors,
            ...buildHeaders
          });
          response.end(state.client);
          return;
        case 'events': {
          response.writeHead(200, {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-store',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no',
            ...cors
          });
          response.write(`retry: 1000\n\n${eventOf()}`);
          listeners.add(response);
          request.on('close', () => listeners.delete(response));
          return;
        }
        default:
          return fail(404, { code: 'not_found', detail: 'unknown_route', message: 'Esa dirección no existe en el servidor de desarrollo.' });
      }
    }

    if (request.method === 'POST' && (route === 'server/call' || route === 'fetch')) {
      const body = await readJsonBody(request);
      if (!body.ok) {
        return body.tooLarge
          ? fail(413, { code: 'invalid', detail: 'payload_too_large', message: 'El pedido pasa del tamaño permitido.' })
          : fail(400, { code: 'invalid', detail: 'invalid_json', message: 'El cuerpo del pedido tiene que ser JSON.' });
      }
      if (route === 'fetch') {
        const outcome = await handlers.signedFetch(body.value);
        if (!outcome.ok) return fail(outcome.httpStatus, { code: outcome.code, detail: outcome.detail, message: outcome.message });
        return json(200, { status: outcome.status, headers: outcome.headers, body: outcome.body, durationMs: outcome.durationMs });
      }
      const payload = body.value;
      if (!isRecord(payload) || typeof payload.fn !== 'string' || (payload.args !== undefined && !Array.isArray(payload.args))) {
        return fail(400, {
          code: 'invalid',
          detail: 'invalid_request',
          message: 'El pedido es `{ fn, args }`: el nombre de la función y la lista de sus argumentos.'
        });
      }
      const outcome = await handlers.callServerFunction(payload.fn, (payload.args ?? []) as JsonValue[], payload.context);
      if (!outcome.ok) return fail(outcome.httpStatus, { code: outcome.code, detail: outcome.detail, message: outcome.message });
      return json(
        200,
        'error' in outcome ? { error: outcome.error, durationMs: outcome.durationMs } : { result: outcome.result, durationMs: outcome.durationMs }
      );
    }

    return fail(405, { code: 'invalid', detail: 'method_not_allowed', message: 'Ese método no está permitido en esta dirección.' });
  };

  const onRequest = (request: IncomingMessage, response: ServerResponse): void => {
    handle(request, response).catch(() => {
      if (!response.headersSent) response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Error interno.\n');
    });
  };

  // `localhost` puede resolver a IPv4 o a IPv6 según el sistema: se escucha en los dos.
  let primary = createServer(onRequest);
  for (let attempt = 0; ; attempt += 1) {
    try {
      await listen(primary, port, '127.0.0.1');
      break;
    } catch (error) {
      if (!isAddressInUse(error)) throw error;
      if (options.strictPort || attempt + 1 >= PORT_ATTEMPTS || port >= MAX_PORT) {
        throw new CliError(
          'port_in_use',
          options.strictPort
            ? `El puerto ${port} está ocupado. Elige otro con \`--port\`, o cierra el programa que lo usa.`
            : `No hay un puerto libre entre ${port - attempt} y ${port}. Elige uno con \`--port\`.`
        );
      }
      port += 1;
      primary = createServer(onRequest);
    }
  }
  // El puerto 0 deja que el sistema elija: se usa en las pruebas.
  port = (primary.address() as AddressInfo).port;
  const secondary = createServer(onRequest);
  try {
    await listen(secondary, port, '::1');
  } catch {
    // Sin IPv6, o con el puerto tomado ahí, alcanza con IPv4.
  }

  const heartbeat = setInterval(() => {
    for (const listener of listeners) listener.write(': ping\n\n');
  }, HEARTBEAT_MS);
  heartbeat.unref();

  const origin = publicUrl ? publicUrl.origin : `http://localhost:${port}`;

  return {
    port,
    origin,
    url: `${origin}/${options.code}`,
    publish: () => {
      const event = eventOf();
      for (const listener of listeners) listener.write(event);
    },
    close: async () => {
      clearInterval(heartbeat);
      for (const listener of listeners) listener.end();
      listeners.clear();
      await Promise.all([closeServer(primary), closeServer(secondary)]);
    }
  };
};
