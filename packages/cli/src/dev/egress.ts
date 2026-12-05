import { createHash, createHmac, randomUUID } from 'node:crypto';
import { sanitizeJson, type ErrorCode, type JsonValue } from '@olibia-internal/protocol';
import type { ConfigConnection } from '../project/config';

// ── La llamada firmada, en desarrollo ───────────────────────────────────────
//
// En una app subida, `fetch` de `olibia/client` sale por el servidor de
// Olibia. Con `olibia dev` sale desde la máquina de quien programa, con las
// mismas reglas: solo https, solo a los hosts de `permittedHosts.fetch`, solo
// las cabeceras permitidas, y firmada si hay un secreto de firma.

export const FETCH_LIMITS = {
  defaultTimeoutMs: 15_000,
  maxTimeoutMs: 30_000,
  maxBodyBytes: 1024 * 1024,
  maxRedirects: 5,
  maxUrlLength: 2048
} as const;

export const SIGNING_SECRET_ENV = 'OLIBIA_SIGNING_SECRET';

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
type Method = (typeof METHODS)[number];

/** Las cabeceras que la app puede mandar. Las demás se descartan. */
const PASSED_HEADERS = new Set(['accept', 'content-type', 'accept-language', 'idempotency-key']);
const APP_HEADER_PREFIX = 'x-app-';

export interface SignedFetchIdentity {
  appId?: string;
  workspaceId?: string;
  userId?: string;
}

export interface SignedFetchContext {
  /** Los prefijos de `permittedHosts.fetch`. */
  permittedHosts: readonly string[];
  connections: readonly ConfigConnection[];
  env: Readonly<Record<string, string | undefined>>;
  identity?: SignedFetchIdentity;
  /** Para las pruebas. Por defecto, el `fetch` de Node. */
  fetchImpl?: typeof fetch;
}

export type SignedFetchOutcome =
  | { ok: true; status: number; headers: Record<string, string>; body: JsonValue; durationMs: number }
  | { ok: false; httpStatus: number; code: ErrorCode; detail: string; message: string };

const failure = (httpStatus: number, code: ErrorCode, detail: string, message: string): SignedFetchOutcome => ({
  ok: false,
  httpStatus,
  code,
  detail,
  message
});

const parseUrl = (value: string): URL | null => {
  try {
    return new URL(value);
  } catch {
    return null;
  }
};

/** Si una URL cae bajo un destino declarado: mismo origen y su ruta como prefijo. */
export const matchesPermittedHost = (url: URL, permitted: string): boolean => {
  const target = parseUrl(permitted);
  if (!target || target.protocol !== 'https:' || url.origin !== target.origin) return false;
  const prefix = target.pathname;
  if (prefix.endsWith('/')) return url.pathname.startsWith(prefix);
  return url.pathname === prefix || url.pathname.startsWith(`${prefix}/`);
};

/** La URL normalizada si puede salir, o por qué no. */
export const decideEgress = (
  value: unknown,
  permitted: readonly string[]
): { allowed: true; url: URL } | { allowed: false; reason: 'invalid' | 'host_not_permitted' } => {
  if (typeof value !== 'string' || value.length > FETCH_LIMITS.maxUrlLength) return { allowed: false, reason: 'invalid' };
  const url = parseUrl(value.trim());
  if (!url || url.protocol !== 'https:' || url.username !== '' || url.password !== '') {
    return { allowed: false, reason: 'invalid' };
  }
  return permitted.some(host => matchesPermittedHost(url, host))
    ? { allowed: true, url }
    : { allowed: false, reason: 'host_not_permitted' };
};

/** La variable de `.env.local` con la credencial de una conexión: `erp` es `OLIBIA_CONNECTION_ERP`. */
export const connectionEnvName = (key: string): string => `OLIBIA_CONNECTION_${key.toUpperCase().replaceAll('-', '_')}`;

/** La firma de un pedido, como la calcula Olibia (HMAC-SHA256 sobre método, URL y cuerpo). */
export const signRequest = (input: { secret: string; timestamp: number; method: string; url: string; body: string }): string => {
  const bodyHash = createHash('sha256').update(input.body).digest('hex');
  const base = `v1:${input.timestamp}:${input.method.toUpperCase()}:${input.url}:${bodyHash}`;
  return `v1=${createHmac('sha256', input.secret).update(base).digest('hex')}`;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

interface ParsedRequest {
  url: URL;
  method: Method;
  headers: Record<string, string>;
  body: string | null;
  connection: ConfigConnection | null;
  timeoutMs: number;
}

const parseRequest = (payload: unknown, context: SignedFetchContext): ParsedRequest | SignedFetchOutcome => {
  if (!isRecord(payload)) return failure(400, 'invalid', 'invalid_request', 'El pedido tiene que ser un objeto con `url`.');
  const decision = decideEgress(payload.url, context.permittedHosts);
  if (!decision.allowed) {
    return decision.reason === 'invalid'
      ? failure(400, 'invalid', 'invalid_url', 'La `url` tiene que ser una dirección https, sin usuario ni contraseña.')
      : failure(
          403,
          'host_not_permitted',
          'host_not_permitted',
          `\`${String(payload.url)}\` no está entre los destinos de \`permittedHosts.fetch\` de olibia.config.ts.`
        );
  }
  const method = payload.method === undefined ? 'GET' : payload.method;
  if (typeof method !== 'string' || !(METHODS as readonly string[]).includes(method)) {
    return failure(400, 'invalid', 'invalid_method', `\`method\` es uno de: ${METHODS.join(', ')}.`);
  }

  const headers: Record<string, string> = {};
  if (payload.headers !== undefined) {
    if (!isRecord(payload.headers)) return failure(400, 'invalid', 'invalid_headers', '`headers` es un objeto de textos.');
    for (const [name, value] of Object.entries(payload.headers)) {
      const lower = name.toLowerCase();
      if (typeof value !== 'string') return failure(400, 'invalid', 'invalid_headers', '`headers` es un objeto de textos.');
      // `Authorization` y las `X-Olibia-` las pone Olibia, nunca la app.
      if (PASSED_HEADERS.has(lower) || lower.startsWith(APP_HEADER_PREFIX)) headers[lower] = value;
    }
  }

  let body: string | null = null;
  if (payload.body !== undefined && payload.body !== null) {
    if (method === 'GET') return failure(400, 'invalid', 'body_not_allowed', 'Un pedido `GET` no lleva cuerpo.');
    const clean = sanitizeJson(payload.body);
    if (clean === undefined) return failure(400, 'invalid', 'invalid_body', 'El `body` tiene que ser JSON.');
    body = JSON.stringify(clean);
    if (Buffer.byteLength(body) > FETCH_LIMITS.maxBodyBytes) {
      return failure(413, 'invalid', 'payload_too_large', 'El cuerpo del pedido pasa de 1 MB.');
    }
    headers['content-type'] ??= 'application/json';
  }

  let connection: ConfigConnection | null = null;
  if (payload.connection !== undefined) {
    connection = context.connections.find(candidate => candidate.key === payload.connection) ?? null;
    if (!connection) {
      return failure(
        403,
        'invalid',
        'connection_not_declared',
        `La conexión \`${String(payload.connection)}\` no está declarada en \`connections\` de olibia.config.ts.`
      );
    }
  }

  let timeoutMs: number = FETCH_LIMITS.defaultTimeoutMs;
  if (payload.timeoutMs !== undefined) {
    if (typeof payload.timeoutMs !== 'number' || !Number.isFinite(payload.timeoutMs) || payload.timeoutMs <= 0) {
      return failure(400, 'invalid', 'invalid_timeout', '`timeoutMs` es un número de milisegundos.');
    }
    timeoutMs = Math.min(payload.timeoutMs, FETCH_LIMITS.maxTimeoutMs);
  }
  return { url: decision.url, method: method as Method, headers, body, connection, timeoutMs };
};

const identityOf = (value: unknown): SignedFetchIdentity => {
  if (!isRecord(value)) return {};
  const text = (item: unknown): string | undefined => (typeof item === 'string' && item.length <= 200 ? item : undefined);
  const identity: SignedFetchIdentity = {};
  const appId = text(value.appId);
  const workspaceId = text(value.workspaceId);
  const userId = text(value.userId);
  if (appId) identity.appId = appId;
  if (workspaceId) identity.workspaceId = workspaceId;
  if (userId) identity.userId = userId;
  return identity;
};

const readBody = async (response: Response): Promise<Uint8Array | null> => {
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > FETCH_LIMITS.maxBodyBytes) return null;
  if (!response.body) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > FETCH_LIMITS.maxBodyBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
};

const REDIRECTS = new Set([301, 302, 303, 307, 308]);

/** Hace la llamada que pidió la app, desde esta máquina. Nunca sale a un host que no esté declarado. */
export const performSignedFetch = async (payload: unknown, context: SignedFetchContext): Promise<SignedFetchOutcome> => {
  const parsed = parseRequest(payload, context);
  if ('ok' in parsed) return parsed;
  const fetchImpl = context.fetchImpl ?? fetch;
  const identity = { ...context.identity, ...(isRecord(payload) ? identityOf(payload.identity) : {}) };

  let authorization: string | null = null;
  if (parsed.connection) {
    const name = connectionEnvName(parsed.connection.key);
    const value = context.env[name];
    if (!value) {
      return failure(
        409,
        'unavailable',
        'connection_missing',
        `Falta la credencial de la conexión \`${parsed.connection.key}\`. En desarrollo va en \`.env.local\`, como \`${name}=...\`.`
      );
    }
    // Un valor con espacio ya trae su esquema (`Basic ...`); si no, es un token.
    authorization = value.includes(' ') ? value : `Bearer ${value}`;
  }

  const secret = context.env[SIGNING_SECRET_ENV];
  const requestId = randomUUID();
  const started = Date.now();
  const signal = AbortSignal.timeout(parsed.timeoutMs);

  let url = parsed.url;
  let method: Method = parsed.method;
  let body = parsed.body;
  try {
    for (let hop = 0; ; hop += 1) {
      const headers: Record<string, string> = { ...parsed.headers };
      if (body === null) delete headers['content-type'];
      if (authorization) headers.authorization = authorization;
      headers['x-olibia-request-id'] = requestId;
      if (identity.appId) headers['x-olibia-app-id'] = identity.appId;
      if (identity.workspaceId) headers['x-olibia-workspace-id'] = identity.workspaceId;
      if (identity.userId) headers['x-olibia-user-id'] = identity.userId;
      if (secret) {
        const timestamp = Math.floor(Date.now() / 1000);
        headers['x-olibia-timestamp'] = String(timestamp);
        headers['x-olibia-signature'] = signRequest({ secret, timestamp, method, url: url.toString(), body: body ?? '' });
      }
      const response = await fetchImpl(url, { method, headers, body, redirect: 'manual', signal });

      const location = response.headers.get('location');
      if (REDIRECTS.has(response.status) && location) {
        if (hop >= FETCH_LIMITS.maxRedirects) {
          return failure(502, 'internal', 'too_many_redirects', 'El destino redirige demasiadas veces.');
        }
        // Una redirección no saca el pedido de los destinos declarados.
        const next = decideEgress(new URL(location, url).toString(), context.permittedHosts);
        if (!next.allowed) {
          return failure(
            403,
            'host_not_permitted',
            'redirect_not_permitted',
            `El destino redirige a \`${location}\`, que no está en \`permittedHosts.fetch\`.`
          );
        }
        url = next.url;
        if (response.status === 303 || ((response.status === 301 || response.status === 302) && method === 'POST')) {
          method = 'GET';
          body = null;
        }
        continue;
      }

      const bytes = await readBody(response);
      if (bytes === null) return failure(502, 'internal', 'response_too_large', 'La respuesta del destino pasa de 1 MB.');
      const text = new TextDecoder().decode(bytes);
      const contentType = response.headers.get('content-type') ?? '';
      let parsedBody: JsonValue = text;
      if (contentType.includes('json') && text !== '') {
        try {
          const json = sanitizeJson(JSON.parse(text) as unknown);
          if (json !== undefined) parsedBody = json;
        } catch {
          // Si dice ser JSON y no lo es, se devuelve el texto tal cual.
        }
      }
      return {
        ok: true,
        status: response.status,
        headers: contentType === '' ? {} : { 'content-type': contentType },
        body: parsedBody,
        durationMs: Date.now() - started
      };
    }
  } catch (error) {
    if (signal.aborted) return failure(504, 'timeout', 'upstream_timeout', 'El destino no respondió a tiempo.');
    const reason = error instanceof Error ? error.message : String(error);
    return failure(502, 'unavailable', 'upstream_unreachable', `No se pudo llegar al destino: ${reason}`);
  }
};
