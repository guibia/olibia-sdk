import type { AppManifest } from '@olibia-internal/protocol';
import { CliError, EXIT } from '../issues';
import { readSession, writeSession, type StoredSession } from './credentials';

// ── La API de Olibia, desde el CLI ──────────────────────────────────────────
//
// Las rutas son las de la épica de apps del SDK: versiones en tres pasos,
// ingreso por dispositivo, registros. Dependen del backend: mientras no haya
// una dirección configurada (`OLIBIA_API_URL`), cada comando explica que el
// servicio todavía no está disponible.

type Env = Readonly<Record<string, string | undefined>>;

export const API_URL_ENV = 'OLIBIA_API_URL';
export const DEPLOY_TOKEN_ENV = 'OLIBIA_DEPLOY_TOKEN';
export const CLI_CLIENT_ID = 'olibia-cli';
const DEVICE_GRANT = 'urn:ietf:params:oauth:grant-type:device_code';
const DEVICE_SCOPES = 'apps:develop apps:logs';

/** Dónde se sube y se administra una app dentro de Olibia. */
export const SDK_PLACE = 'Configuración > Developers > SDK';

/**
 * Lo que un comando necesita de Olibia y todavía puede no estar. Cada
 * servicio dice lo suyo: qué falta y qué se puede hacer mientras tanto.
 */
export interface RemoteService {
  /** La frase completa que dice que todavía no está. */
  unavailable: string;
  /** Qué hacer mientras tanto, en una línea. */
  meanwhile: string;
}

const NO_SESSION_NEEDED = 'Hoy no hace falta una sesión: `olibia dev`, `olibia validate` y `olibia build` funcionan en tu máquina.';

export const SERVICES = {
  versions: {
    unavailable: 'El servicio de versiones de Olibia todavía no está disponible.',
    meanwhile: `Mientras tanto, genera el archivo con \`olibia build\` y súbelo en Olibia, en ${SDK_PLACE}.`
  },
  logs: {
    unavailable: 'Los registros de una app todavía no están disponibles desde la terminal.',
    meanwhile: 'En desarrollo se ven en la terminal de `olibia dev` y en la consola del navegador.'
  },
  secrets: {
    unavailable: 'Los secretos de una app todavía no están disponibles en Olibia.',
    meanwhile: 'En desarrollo van en `.env.local`: `olibia dev` se los da a las funciones de servidor.'
  },
  login: {
    unavailable: 'El inicio de sesión desde la terminal todavía no está disponible.',
    meanwhile: NO_SESSION_NEEDED
  },
  session: {
    unavailable: 'La sesión de Olibia desde la terminal todavía no está disponible.',
    meanwhile: NO_SESSION_NEEDED
  }
} as const satisfies Record<string, RemoteService>;

/** El error de un comando que necesita un servicio que todavía no está. */
export const unavailable = (service: RemoteService): CliError =>
  new CliError('service_unavailable', `${service.unavailable}\n${service.meanwhile}`, EXIT.unavailable);

export interface RemoteTarget {
  apiUrl: string;
  token: string;
  /** De dónde salió el token. */
  source: 'flag' | 'deploy-token' | 'login';
}

const trimUrl = (url: string): string => url.replace(/\/+$/, '');

/** La dirección de la API, o `null` si no está configurada. */
export const apiUrlOf = (env: Env = process.env): string | null => {
  const value = env[API_URL_ENV]?.trim();
  if (value) return trimUrl(value);
  return readSession(env)?.apiUrl ?? null;
};

/** A dónde llamar y con qué token. Lanza si falta la dirección o la sesión. */
export const resolveRemote = (service: RemoteService, options: { token?: string | undefined; env?: Env } = {}): RemoteTarget => {
  const env = options.env ?? process.env;
  const apiUrl = apiUrlOf(env);
  if (!apiUrl) throw unavailable(service);
  if (options.token) return { apiUrl, token: options.token, source: 'flag' };
  const deployToken = env[DEPLOY_TOKEN_ENV]?.trim();
  if (deployToken) return { apiUrl, token: deployToken, source: 'deploy-token' };
  const session = readSession(env);
  if (session && trimUrl(session.apiUrl) === apiUrl) return { apiUrl, token: session.accessToken, source: 'login' };
  throw new CliError(
    'not_logged_in',
    `No hay una sesión iniciada. Corre \`olibia login\`, o define \`${DEPLOY_TOKEN_ENV}\` con el token de despliegue de la app.`
  );
};

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const errorOfResponse = (status: number, body: unknown): ApiError => {
  const source = isRecord(body) && isRecord(body.error) ? body.error : body;
  const code = isRecord(source) && typeof source.code === 'string' ? source.code : `http_${status}`;
  const message = isRecord(source) && typeof source.message === 'string' ? source.message : `Olibia respondió ${status}.`;
  return new ApiError(status, code, message);
};

export interface ApiClient {
  readonly target: RemoteTarget;
  get<T>(path: string): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  put<T>(path: string, body: unknown): Promise<T>;
  /** Borra un recurso. No devuelve nada. */
  delete(path: string): Promise<void>;
  /** Una respuesta sin leer, para seguir un flujo de eventos. */
  stream(path: string): Promise<Response>;
}

export const createApiClient = (target: RemoteTarget, fetchImpl: typeof fetch = fetch): ApiClient => {
  const call = async (method: string, path: string, body?: unknown, accept = 'application/json'): Promise<Response> => {
    let response: Response;
    try {
      response = await fetchImpl(`${target.apiUrl}${path}`, {
        method,
        headers: {
          Accept: accept,
          Authorization: `Bearer ${target.token}`,
          'User-Agent': CLI_CLIENT_ID,
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new CliError('network_error', `No se pudo conectar con Olibia (${target.apiUrl}): ${reason}`);
    }
    if (response.status === 401) {
      throw new CliError(
        'unauthorized',
        target.source === 'login'
          ? 'La sesión venció o fue revocada. Corre `olibia login` de nuevo.'
          : 'Olibia no aceptó el token. Revisa que sea el token de despliegue de esta app y que siga vigente.'
      );
    }
    return response;
  };
  const json = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    const response = await call(method, path, body);
    const text = await response.text();
    let parsed: unknown = null;
    try {
      parsed = text === '' ? null : (JSON.parse(text) as unknown);
    } catch {
      parsed = null;
    }
    if (!response.ok) throw errorOfResponse(response.status, parsed);
    // Las respuestas de la API van dentro de `data`.
    return (isRecord(parsed) && 'data' in parsed ? parsed.data : parsed) as T;
  };
  return {
    target,
    get: path => json('GET', path),
    post: (path, body) => json('POST', path, body ?? {}),
    put: (path, body) => json('PUT', path, body),
    delete: async path => {
      await json<unknown>('DELETE', path);
    },
    stream: async path => {
      const response = await call('GET', path, undefined, 'text/event-stream');
      if (!response.ok) throw errorOfResponse(response.status, null);
      return response;
    }
  };
};

// ── Apps y versiones ────────────────────────────────────────────────────────

export interface RemoteApp {
  id: string;
  slug: string;
  name: string;
}

export interface VersionNumber {
  major: number;
  minor: number;
}

export interface UploadTarget {
  url: string;
  headers?: Record<string, string>;
}

export interface CreatedVersion {
  version: VersionNumber;
  /** Sin `client` en una app sin interfaz: no hay código que subir. */
  uploads: { client?: UploadTarget };
}

export interface RemoteVersion {
  version: VersionNumber;
  publication_status: string;
  is_active: boolean;
  created_at: string;
  published_at: string | null;
}

export interface RemoteCheckIssue {
  code: string;
  path?: string;
  message?: string;
}

export interface RemoteCheck {
  key: string;
  status: string;
  blocking: boolean;
  issues?: RemoteCheckIssue[];
}

export interface RemoteChecks {
  status: 'running' | 'passed' | 'failed';
  checks: RemoteCheck[];
  changes?: Record<string, string[]>;
}

export const versionLabel = (version: VersionNumber): string => `${version.major}.${version.minor}`;

export const findApp = async (client: ApiClient, slug: string): Promise<RemoteApp | null> => {
  const apps = await client.get<RemoteApp[]>(`/v1/apps?kind=sdk&slug=${encodeURIComponent(slug)}`);
  return (Array.isArray(apps) ? apps : []).find(app => app.slug === slug) ?? null;
};

export const findOrCreateApp = async (client: ApiClient, app: { slug: string; name: string }): Promise<RemoteApp> =>
  (await findApp(client, app.slug)) ?? client.post<RemoteApp>('/v1/apps', { kind: 'sdk', slug: app.slug, name: app.name });

/**
 * Los tres pasos de subir una versión: abrirla, subir el código y cerrarla.
 * Una app sin interfaz no tiene código del cliente (`client: null`): se abre
 * y se cierra, sin subir nada.
 */
export const uploadVersion = async (
  client: ApiClient,
  input: { appId: string; manifest: AppManifest; client: Uint8Array | null; bump: 'minor' | 'major' },
  fetchImpl: typeof fetch = fetch
): Promise<VersionNumber> => {
  const base = `/v1/apps/${encodeURIComponent(input.appId)}/versions`;
  const created = await client.post<CreatedVersion>(base, { manifest: input.manifest, bump: input.bump });
  if (input.client !== null) {
    const upload = created.uploads.client;
    if (!upload) throw new CliError('upload_failed', 'Olibia no dijo a dónde subir el código de la app.');
    const response = await fetchImpl(upload.url, {
      method: 'PUT',
      headers: { 'Content-Type': 'text/javascript', ...upload.headers },
      body: input.client
    });
    if (!response.ok) {
      throw new CliError('upload_failed', `No se pudo subir el código de la app (el almacenamiento respondió ${response.status}).`);
    }
  }
  await client.post(`${base}/${versionLabel(created.version)}/complete`);
  return created.version;
};

export const getChecks = (client: ApiClient, appId: string, version: VersionNumber): Promise<RemoteChecks> =>
  client.get<RemoteChecks>(`/v1/apps/${encodeURIComponent(appId)}/versions/${versionLabel(version)}/checks`);

export const listVersions = (client: ApiClient, appId: string): Promise<RemoteVersion[]> =>
  client.get<RemoteVersion[]>(`/v1/apps/${encodeURIComponent(appId)}/versions`);

/** Cuánto espera `--wait` a los chequeos, si no se dice otra cosa. */
export const DEFAULT_CHECKS_TIMEOUT_MS = 5 * 60_000;

/**
 * Espera a que terminen los chequeos automáticos de una versión. Si se acaba
 * el tiempo, devuelve lo último que se supo, todavía con `status: 'running'`:
 * que no terminen a tiempo no es lo mismo que un chequeo que falla.
 */
export const waitForChecks = async (
  client: ApiClient,
  appId: string,
  version: VersionNumber,
  options: { intervalMs?: number; timeoutMs?: number } = {}
): Promise<RemoteChecks> => {
  // Los chequeos suelen tardar poco: se consulta seguido al principio y más espaciado después.
  let intervalMs = options.intervalMs ?? 500;
  const deadline = Date.now() + (options.timeoutMs ?? DEFAULT_CHECKS_TIMEOUT_MS);
  for (;;) {
    const checks = await getChecks(client, appId, version);
    if (checks.status !== 'running') return checks;
    const left = deadline - Date.now();
    if (left <= 0) return checks;
    await new Promise(resolve => setTimeout(resolve, Math.min(intervalMs, left)));
    intervalMs = Math.min(Math.round(intervalMs * 1.5), 3000);
  }
};

/** Los chequeos que bloquean y fallaron. */
export const blockingFailures = (checks: RemoteChecks): RemoteCheck[] =>
  checks.checks.filter(check => check.blocking && check.status === 'failed');

// ── Secretos ────────────────────────────────────────────────────────────────
//
// Las llaves de quien programa (la de su proveedor de correo, el secreto de
// cliente de un OAuth). Son de solo escritura: Olibia las guarda cifradas y
// nunca las devuelve. Llegan a las funciones de servidor en `process.env`.

export const SECRET_ENVIRONMENTS = ['production', 'development'] as const;

export type SecretEnvironment = (typeof SECRET_ENVIRONMENTS)[number];

export interface RemoteSecret {
  name: string;
  environment: SecretEnvironment;
  updated_at?: string;
}

/** Los límites de un secreto, los mismos que hace cumplir Olibia. */
export const SECRET_LIMITS = {
  nameBytes: 256,
  valueBytes: 64 * 1024,
  reservedPrefix: 'OLIBIA_'
} as const;

const SECRET_NAME = /^[A-Z][A-Z0-9_]*$/;

/** Por qué un nombre no sirve para un secreto, o `null` si sirve. */
export const secretNameProblem = (name: string): string | null => {
  if (!SECRET_NAME.test(name) || Buffer.byteLength(name) > SECRET_LIMITS.nameBytes) {
    return `El nombre de un secreto va en mayúsculas, con números y guion bajo, y empieza con una letra: \`CLAVE_DEL_CORREO\`. Mide hasta ${SECRET_LIMITS.nameBytes} caracteres.`;
  }
  if (name.startsWith(SECRET_LIMITS.reservedPrefix)) {
    return `Los nombres que empiezan con \`${SECRET_LIMITS.reservedPrefix}\` están reservados para Olibia. Elige otro.`;
  }
  return null;
};

const secretsPath = (appId: string, name?: string): string =>
  `/v1/apps/${encodeURIComponent(appId)}/secrets${name === undefined ? '' : `/${encodeURIComponent(name)}`}`;

/** Los nombres de los secretos y cuándo cambiaron. El valor nunca vuelve. */
export const listSecrets = (client: ApiClient, appId: string): Promise<RemoteSecret[]> =>
  client.get<RemoteSecret[]>(secretsPath(appId));

/** Define o reemplaza un secreto. Vale desde la ejecución siguiente, sin publicar otra versión. */
export const setSecret = (
  client: ApiClient,
  appId: string,
  input: { name: string; value: string; environment: SecretEnvironment }
): Promise<RemoteSecret> => client.put<RemoteSecret>(secretsPath(appId, input.name), { value: input.value, environment: input.environment });

export const deleteSecret = (client: ApiClient, appId: string, name: string): Promise<void> =>
  client.delete(secretsPath(appId, name));

// ── Registros ───────────────────────────────────────────────────────────────

export interface RemoteLog {
  at: string;
  level: string;
  kind: string;
  name: string;
  version?: string;
  status?: string;
  duration_ms?: number;
  message?: string;
}

export interface LogsQuery {
  since?: string | undefined;
  level?: string | undefined;
  kind?: string | undefined;
}

const logsQuery = (query: LogsQuery): string => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (typeof value === 'string' && value !== '') params.set(key, value);
  }
  const text = params.toString();
  return text === '' ? '' : `?${text}`;
};

export const getLogs = (client: ApiClient, appId: string, query: LogsQuery = {}): Promise<RemoteLog[]> =>
  client.get<RemoteLog[]>(`/v1/apps/${encodeURIComponent(appId)}/logs${logsQuery(query)}`);

/** Sigue los registros en vivo. Termina cuando el servidor corta o se aborta. */
export const followLogs = async (
  client: ApiClient,
  appId: string,
  query: LogsQuery,
  onLog: (log: RemoteLog) => void
): Promise<void> => {
  const response = await client.stream(`/v1/apps/${encodeURIComponent(appId)}/logs/stream${logsQuery(query)}`);
  if (!response.body) return;
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
    buffer += decoder.decode(chunk, { stream: true });
    let end = buffer.indexOf('\n\n');
    while (end !== -1) {
      const event = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      const data = event
        .split('\n')
        .filter(line => line.startsWith('data:'))
        .map(line => line.slice(5).trim())
        .join('\n');
      if (data !== '') {
        try {
          onLog(JSON.parse(data) as RemoteLog);
        } catch {
          // Una línea que no es JSON se ignora.
        }
      }
      end = buffer.indexOf('\n\n');
    }
  }
};

// ── Sesión ──────────────────────────────────────────────────────────────────

export interface RemoteSelf {
  user?: { id?: string; name?: string; email?: string };
  workspace?: { id?: string; name?: string };
  app?: { slug?: string; name?: string };
}

export const getSelf = (client: ApiClient): Promise<RemoteSelf> => client.get<RemoteSelf>('/v1/self');

export interface DeviceAuthorization {
  device_code: string;
  user_code: string;
  verification_uri: string;
  verification_uri_complete?: string;
  expires_in: number;
  interval?: number;
}

const form = (values: Record<string, string>): { headers: Record<string, string>; body: string } => ({
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', 'User-Agent': CLI_CLIENT_ID },
  body: new URLSearchParams(values).toString()
});

const oauthJson = async (response: Response): Promise<Record<string, unknown>> => {
  try {
    const data: unknown = await response.json();
    return isRecord(data) ? (isRecord(data.data) ? data.data : data) : {};
  } catch {
    return {};
  }
};

/** Paso 1 del ingreso por dispositivo (RFC 8628): pide el código que la persona acepta en Olibia. */
export const startDeviceLogin = async (apiUrl: string, fetchImpl: typeof fetch = fetch): Promise<DeviceAuthorization> => {
  let response: Response;
  try {
    response = await fetchImpl(`${apiUrl}/v1/oauth/device_authorization`, {
      method: 'POST',
      ...form({ client_id: CLI_CLIENT_ID, scope: DEVICE_SCOPES })
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new CliError('network_error', `No se pudo conectar con Olibia (${apiUrl}): ${reason}`);
  }
  const data = await oauthJson(response);
  if (!response.ok || typeof data.device_code !== 'string' || typeof data.user_code !== 'string' || typeof data.verification_uri !== 'string') {
    if (response.status === 404) throw unavailable(SERVICES.login);
    throw new CliError('login_failed', `Olibia no pudo iniciar el ingreso (respondió ${response.status}).`);
  }
  return {
    device_code: data.device_code,
    user_code: data.user_code,
    verification_uri: data.verification_uri,
    ...(typeof data.verification_uri_complete === 'string' ? { verification_uri_complete: data.verification_uri_complete } : {}),
    expires_in: typeof data.expires_in === 'number' ? data.expires_in : 600,
    ...(typeof data.interval === 'number' ? { interval: data.interval } : {})
  };
};

/** Paso 2: consulta hasta que la persona acepta, rechaza o el código vence. */
export const finishDeviceLogin = async (
  apiUrl: string,
  device: DeviceAuthorization,
  options: { fetchImpl?: typeof fetch; env?: Env; sleep?: (ms: number) => Promise<void> } = {}
): Promise<StoredSession> => {
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms)));
  let intervalMs = (device.interval ?? 5) * 1000;
  const deadline = Date.now() + device.expires_in * 1000;
  while (Date.now() < deadline) {
    await sleep(intervalMs);
    const response = await fetchImpl(`${apiUrl}/v1/oauth/token`, {
      method: 'POST',
      ...form({ grant_type: DEVICE_GRANT, device_code: device.device_code, client_id: CLI_CLIENT_ID })
    });
    const data = await oauthJson(response);
    if (response.ok && typeof data.access_token === 'string') {
      const session: StoredSession = {
        apiUrl,
        accessToken: data.access_token,
        ...(typeof data.refresh_token === 'string' ? { refreshToken: data.refresh_token } : {}),
        ...(typeof data.expires_in === 'number' ? { expiresAt: Date.now() + data.expires_in * 1000 } : {})
      };
      writeSession(session, options.env);
      return session;
    }
    const code = typeof data.error === 'string' ? data.error : '';
    if (code === 'authorization_pending') continue;
    if (code === 'slow_down') {
      intervalMs += 5000;
      continue;
    }
    if (code === 'access_denied') throw new CliError('login_denied', 'El ingreso se rechazó en Olibia.');
    if (code === 'expired_token') break;
    throw new CliError('login_failed', `Olibia no pudo completar el ingreso (respondió ${response.status}).`);
  }
  throw new CliError('login_expired', 'El código venció antes de aceptarlo. Corre `olibia login` de nuevo.');
};

/** Revoca el token en Olibia. Si falla, la sesión local se borra igual. */
export const revokeSession = async (session: StoredSession, fetchImpl: typeof fetch = fetch): Promise<void> => {
  try {
    await fetchImpl(`${trimUrl(session.apiUrl)}/v1/oauth/revoke`, {
      method: 'POST',
      ...form({ token: session.refreshToken ?? session.accessToken, client_id: CLI_CLIENT_ID })
    });
  } catch {
    // Sin red no se puede revocar: el token vence solo.
  }
};
