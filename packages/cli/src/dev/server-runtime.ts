import { AsyncLocalStorage } from 'node:async_hooks';
import type { JsonValue } from '@olibia-internal/protocol';
import type { ConfigConnection } from '../project/config';
import { connectionEnvName } from './egress';

// ── `olibia/server`, en desarrollo ──────────────────────────────────────────
//
// El código de un `*.server.ts` usa `olibia/server`, que busca quién lo corre
// en `globalThis.__OLIBIA_SERVER__`. En una app subida lo pone Olibia; con
// `olibia dev` lo pone el CLI, con lo que se puede dar en una máquina:
// conexiones desde `.env.local`, un `kv` en memoria y los ajustes en memoria.
// No reproduce el aislamiento ni la salida cerrada del servidor de Olibia.

export const SERVER_GLOBAL = '__OLIBIA_SERVER__';
export const USER_TOKEN_ENV = 'OLIBIA_DEV_USER_TOKEN';

/** Quién disparó la función. Lo manda Olibia en cada llamada; si no, una persona de prueba. */
export interface DevServerUser {
  id: string;
  name?: string;
  email?: string;
  role?: string;
}

export interface ServerCallContext {
  user: DevServerUser;
}

type Stored = string | number | boolean | null;

type Connection = { kind: 'secret'; value: string } | { kind: 'oauth2'; accessToken: string; expiresAt?: string };

/** La misma marca que usan los errores del SDK: `isOlibiaError` los reconoce. */
const ERROR_BRAND = Symbol.for('olibia.error');

class DevServerError extends Error {
  readonly code: string;
  readonly [ERROR_BRAND] = true;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'OlibiaError';
    this.code = code;
  }
}

/** Lo que el CLI no puede dar en una máquina: el mismo error que da una app subida sin servidor. */
const unavailable = (message: string): DevServerError => {
  const error = new DevServerError('server_functions_unavailable', message);
  error.name = 'ServerFunctionsUnavailableError';
  return error;
};

export const DEFAULT_DEV_USER: DevServerUser = { id: 'dev', name: 'Desarrollo' };

export interface DevServerRuntime {
  /** Corre una función de servidor sabiendo quién la disparó. */
  run<T>(context: ServerCallContext, fn: () => T): T;
  /** Las conexiones declaradas pueden cambiar con cada compilación. */
  setConnections(connections: readonly ConfigConnection[]): void;
  /** Quita el global. */
  dispose(): void;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** La persona que viene en el pedido de Olibia, si viene bien formada. */
export const userOfContext = (value: unknown): DevServerUser => {
  if (!isRecord(value) || !isRecord(value.user) || typeof value.user.id !== 'string') return DEFAULT_DEV_USER;
  const { id, name, email, role } = value.user;
  return {
    id,
    ...(typeof name === 'string' ? { name } : {}),
    ...(typeof email === 'string' ? { email } : {}),
    ...(typeof role === 'string' ? { role } : {})
  };
};

export const installServerRuntime = (env: NodeJS.ProcessEnv = process.env): DevServerRuntime => {
  const calls = new AsyncLocalStorage<ServerCallContext>();
  const kv = new Map<string, { value: JsonValue; expiresAt: number | null }>();
  const settings = new Map<string, Stored>();
  let connections: readonly ConfigConnection[] = [];

  const connectionOf = (key: string, scope: 'workspace' | 'user'): Connection => {
    const declared = connections.find(connection => connection.key === key);
    if (!declared) {
      throw new DevServerError('invalid', `La conexión \`${key}\` no está declarada en \`connections\` de olibia.config.ts.`);
    }
    if (declared.scope !== scope) {
      throw new DevServerError(
        'invalid',
        `La conexión \`${key}\` es ${declared.scope === 'workspace' ? 'del espacio: se lee con `getWorkspaceConnection`' : 'de cada persona: se lee con `getUserConnection`'}.`
      );
    }
    const name = connectionEnvName(key);
    const value = env[name];
    if (!value) {
      throw new DevServerError(
        'unavailable',
        `Falta la credencial de la conexión \`${key}\`. En desarrollo va en \`.env.local\`, como \`${name}=...\`.`
      );
    }
    return declared.kind === 'oauth2' ? { kind: 'oauth2', accessToken: value } : { kind: 'secret', value };
  };

  const webhooksUnavailable = (): never => {
    throw unavailable('Los webhooks entrantes todavía no corren en `olibia dev`.');
  };

  const runtime = {
    getUserToken: async (): Promise<string> => {
      const token = env[USER_TOKEN_ENV];
      if (!token) {
        throw unavailable(
          `En \`olibia dev\` no hay un token de la persona. Para probar llamadas a la API, pon uno en \`.env.local\` como \`${USER_TOKEN_ENV}=...\`.`
        );
      }
      return token;
    },
    getAppToken: async (): Promise<string> => {
      throw unavailable('El token de app todavía no existe: llega con el servidor de Olibia.');
    },
    getCurrentUser: async (): Promise<DevServerUser> => calls.getStore()?.user ?? DEFAULT_DEV_USER,
    kv: {
      get: async (key: string): Promise<JsonValue | null> => {
        const entry = kv.get(key);
        if (!entry) return null;
        if (entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
          kv.delete(key);
          return null;
        }
        return entry.value;
      },
      set: async (key: string, value: JsonValue, options?: { ttlSeconds?: number }): Promise<void> => {
        kv.set(key, { value, expiresAt: options?.ttlSeconds ? Date.now() + options.ttlSeconds * 1000 : null });
      },
      delete: async (key: string): Promise<void> => {
        kv.delete(key);
      }
    },
    getWorkspaceConnection: async (key: string): Promise<Connection> => connectionOf(key, 'workspace'),
    getUserConnection: async (key: string): Promise<Connection> => connectionOf(key, 'user'),
    webhooks: {
      create: async (): Promise<never> => webhooksUnavailable(),
      update: async (): Promise<never> => webhooksUnavailable(),
      delete: async (): Promise<never> => webhooksUnavailable(),
      list: async (): Promise<never[]> => []
    },
    settings: {
      get: async (): Promise<Record<string, Stored>> => Object.fromEntries(settings),
      set: async (key: string, value: Stored): Promise<void> => {
        settings.set(key, value);
      }
    }
  };

  const target = globalThis as Record<string, unknown>;
  const previous = target[SERVER_GLOBAL];
  target[SERVER_GLOBAL] = runtime;

  return {
    run: (context, fn) => calls.run(context, fn),
    setConnections: next => {
      connections = next;
    },
    dispose: () => {
      if (target[SERVER_GLOBAL] !== runtime) return;
      if (previous === undefined) delete target[SERVER_GLOBAL];
      else target[SERVER_GLOBAL] = previous;
    }
  };
};
