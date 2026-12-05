// `olibia/server`: lo que usa el código de un `*.server.ts`, de un webhook o
// de un evento. Ese código no corre en el navegador.
//
// Todo esto depende del backend de Olibia (épica 65). Mientras no exista, una
// app subida no tiene dónde correrlo y cada función falla con
// `server_functions_unavailable`. Con `olibia dev`, el CLI lo corre en la
// máquina de quien programa y deja listo `globalThis.__OLIBIA_SERVER__`.
//
// `fetch`, `Request`, `Response`, `Headers` y `process` son la excepción: son
// los de la plataforma y funcionan donde sea que corra el servidor.

import type { JsonValue } from '@olibia-internal/protocol';
import {
  ServerFunctionsUnavailableError,
  type SettingsSchema,
  type SettingsValues
} from '@olibia-internal/runtime/shared';

export type { JsonValue } from '@olibia-internal/protocol';
export type { SettingsSchema, SettingsValues } from '@olibia-internal/runtime/shared';

/** Quién disparó la función. */
export interface ServerUser {
  id: string;
  name?: string;
  email?: string;
  role?: string;
}

/** Una conexión declarada en `olibia.config.ts`, con el valor que se cargó en Olibia. */
export type Connection =
  | { kind: 'secret'; value: string }
  | { kind: 'oauth2'; accessToken: string; expiresAt?: string };

export interface KvSetOptions {
  /** Cuánto dura el valor, en segundos. Sin esto, no vence. */
  ttlSeconds?: number;
}

/** Un almacén de clave y valor, por app y por espacio. */
export interface KvStore {
  get<T extends JsonValue = JsonValue>(key: string): Promise<T | null>;
  set(key: string, value: JsonValue, options?: KvSetOptions): Promise<void>;
  delete(key: string): Promise<void>;
}

/** Un webhook entrante registrado en ejecución. */
export interface WebhookHandlerInfo {
  id: string;
  /** La URL pública que recibe los pedidos. */
  url: string;
  /** El archivo que lo atiende, como `src/app/webhooks/pagos.webhook.ts`. */
  fileName: string;
  /** Un dato propio para reconocerlo después. */
  externalId?: string;
}

// ── La red y el entorno del servidor ────────────────────────────────────────
//
// El código de una app no tiene `fetch` ni `process` globales: así, usarlos en
// el código del cliente falla al compilar. Un archivo de servidor los importa
// de acá. Son los de la plataforma donde corre el servidor, con sus tipos.

/** Las cabeceras de un pedido o de una respuesta. */
export interface Headers {
  append(name: string, value: string): void;
  delete(name: string): void;
  get(name: string): string | null;
  has(name: string): boolean;
  set(name: string, value: string): void;
  forEach(callback: (value: string, name: string) => void): void;
  entries(): IterableIterator<[string, string]>;
  keys(): IterableIterator<string>;
  values(): IterableIterator<string>;
  [Symbol.iterator](): IterableIterator<[string, string]>;
}

export type HeadersInit = Headers | Readonly<Record<string, string>> | readonly (readonly [string, string])[];

/** El cuerpo de un pedido o de una respuesta. */
export type BodyInit = string | ArrayBuffer | ArrayBufferView;

interface Body {
  readonly bodyUsed: boolean;
  /** El cuerpo como JSON. El tipo es el que se le pida: conviene revisarlo antes de confiar. */
  json<T = unknown>(): Promise<T>;
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface RequestInit {
  method?: string;
  headers?: HeadersInit;
  body?: BodyInit | null;
  redirect?: 'follow' | 'error' | 'manual';
  /** Un `AbortSignal`, para cortar el pedido. */
  signal?: unknown;
}

export interface Request extends Body {
  readonly url: string;
  readonly method: string;
  readonly headers: Headers;
  clone(): Request;
}

export interface ResponseInit {
  status?: number;
  statusText?: string;
  headers?: HeadersInit;
}

export interface Response extends Body {
  readonly status: number;
  readonly statusText: string;
  /** Si el estado está entre 200 y 299. */
  readonly ok: boolean;
  readonly headers: Headers;
  readonly url: string;
  readonly redirected: boolean;
  clone(): Response;
}

interface HeadersConstructor {
  new (init?: HeadersInit): Headers;
}

interface RequestConstructor {
  new (input: string | { readonly href: string } | Request, init?: RequestInit): Request;
}

interface ResponseConstructor {
  new (body?: BodyInit | null, init?: ResponseInit): Response;
  /** Una respuesta con un cuerpo JSON. */
  json(data: unknown, init?: ResponseInit): Response;
  error(): Response;
  redirect(url: string, status?: number): Response;
}

/** El entorno del servidor. */
export interface ServerProcess {
  /** Las variables de entorno: las de `.env` en `olibia dev`, los secretos de la app en Olibia. */
  readonly env: Readonly<Record<string, string | undefined>>;
}

interface Platform {
  fetch?: (input: string | { readonly href: string } | Request, init?: RequestInit) => Promise<Response>;
  Headers?: HeadersConstructor;
  Request?: RequestConstructor;
  Response?: ResponseConstructor;
  process?: { env?: Record<string, string | undefined> };
}

const platform = globalThis as unknown as Platform;

/** Una clase que falla al usarse: la plataforma no trae la de verdad. */
const missing = <T>(name: string): T =>
  class {
    constructor() {
      throw new ServerFunctionsUnavailableError(`\`${name}\` no existe donde está corriendo este código.`);
    }
  } as unknown as T;

/**
 * Un pedido HTTP desde el servidor, a cualquier host. Solo para archivos de
 * servidor: el código del cliente usa `fetch` de `olibia/client`.
 */
export const fetch = (input: string | { readonly href: string } | Request, init?: RequestInit): Promise<Response> => {
  const run = platform.fetch;
  if (typeof run !== 'function') return Promise.reject(new ServerFunctionsUnavailableError());
  return run(input, init);
};

export const Headers: HeadersConstructor = platform.Headers ?? missing<HeadersConstructor>('Headers');

export const Request: RequestConstructor = platform.Request ?? missing<RequestConstructor>('Request');

export const Response: ResponseConstructor = platform.Response ?? missing<ResponseConstructor>('Response');

/** `process.env`, con tipos. Fuera de un servidor, `env` está vacío. */
export const process: ServerProcess = {
  get env() {
    return platform.process?.env ?? {};
  }
};

/** Lo que exporta por defecto un `*.webhook.ts`. */
export type WebhookHandler = (request: Request) => Response | Promise<Response>;

/** Lo que recibe un archivo de `src/app/events/`. */
export interface AppEvent {
  type: 'app-installed' | 'app-uninstalled' | 'connection-added' | 'connection-removed';
  workspace: { id: string };
  /** Solo en los eventos de conexión. */
  connection?: { key: string; scope: 'workspace' | 'user'; userId?: string };
}

/** Lo que exporta por defecto un archivo de `src/app/events/`. */
export type AppEventHandler = (event: AppEvent) => void | Promise<void>;

type Stored = string | number | boolean | null;

/**
 * Lo que tiene que dejar listo quien corre el código de servidor (Olibia, o
 * el CLI en `olibia dev`) en `globalThis.__OLIBIA_SERVER__`.
 */
export interface ServerRuntime {
  getUserToken(): Promise<string>;
  getAppToken(): Promise<string>;
  getCurrentUser(): Promise<ServerUser>;
  kv: KvStore;
  getWorkspaceConnection(key: string): Promise<Connection>;
  getUserConnection(key: string): Promise<Connection>;
  webhooks: {
    create(input: { fileName: string; externalId?: string }): Promise<WebhookHandlerInfo>;
    update(id: string, input: { fileName?: string; externalId?: string }): Promise<WebhookHandlerInfo>;
    delete(id: string): Promise<void>;
    list(): Promise<WebhookHandlerInfo[]>;
  };
  settings: {
    get(): Promise<Record<string, Stored>>;
    set(key: string, value: Stored): Promise<void>;
  };
}

/** El nombre del global que pone quien corre el código de servidor. */
export const SERVER_GLOBAL = '__OLIBIA_SERVER__';

const runtime = (): ServerRuntime => {
  const found = (globalThis as { [SERVER_GLOBAL]?: ServerRuntime })[SERVER_GLOBAL];
  if (!found) throw new ServerFunctionsUnavailableError();
  return found;
};

/**
 * Un token corto de quien disparó la función, para llamar a la API de Olibia
 * como esa persona.
 */
export const getUserToken = async (): Promise<string> => runtime().getUserToken();

/** Un token de la app, con los alcances que aprobó quien administra. */
export const getAppToken = async (): Promise<string> => runtime().getAppToken();

/** Quién disparó la función. */
export const getCurrentUser = async (): Promise<ServerUser> => runtime().getCurrentUser();

/** Clave y valor, por app y por espacio. */
export const kv: KvStore = {
  get: async <T extends JsonValue = JsonValue>(key: string): Promise<T | null> => runtime().kv.get<T>(key),
  set: async (key, value, options) => runtime().kv.set(key, value, options),
  delete: async key => runtime().kv.delete(key)
};

/** La conexión del espacio con esa clave. Si falta, Olibia corta y pide conectarla. */
export const getWorkspaceConnection = async (key: string): Promise<Connection> =>
  runtime().getWorkspaceConnection(key);

/** La conexión de quien disparó la función, con esa clave. */
export const getUserConnection = async (key: string): Promise<Connection> => runtime().getUserConnection(key);

/** Registra un webhook entrante y devuelve su URL pública. */
export const createWebhookHandler = async (input: {
  fileName: string;
  externalId?: string;
}): Promise<WebhookHandlerInfo> => runtime().webhooks.create(input);

export const updateWebhookHandler = async (
  id: string,
  input: { fileName?: string; externalId?: string }
): Promise<WebhookHandlerInfo> => runtime().webhooks.update(id, input);

export const deleteWebhookHandler = async (id: string): Promise<void> => runtime().webhooks.delete(id);

export const listWebhookHandlers = async (): Promise<WebhookHandlerInfo[]> => runtime().webhooks.list();

const project = <S extends SettingsSchema>(schema: S, stored: Readonly<Record<string, Stored>>): SettingsValues<S> =>
  Object.fromEntries(Object.keys(schema.fields).map(key => [key, stored[key] ?? null])) as SettingsValues<S>;

/** Los ajustes de la app, desde el servidor. */
export const Settings = {
  getSettings: async <S extends SettingsSchema>(schema: S): Promise<SettingsValues<S>> =>
    project(schema, await runtime().settings.get()),
  setSettings: async <S extends SettingsSchema>(schema: S, values: Partial<SettingsValues<S>>): Promise<void> => {
    const server = runtime();
    for (const [key, value] of Object.entries(values)) {
      if (!Object.prototype.hasOwnProperty.call(schema.fields, key)) continue;
      await server.settings.set(key, (value ?? null) as Stored);
    }
  }
};

const bytesOf = (value: string | Uint8Array): Uint8Array =>
  typeof value === 'string' ? new TextEncoder().encode(value) : value;

/**
 * Compara dos valores sin delatar por el tiempo cuánto se parecen. Para
 * revisar la firma de un webhook. No depende del backend: funciona siempre.
 */
export const timingSafeEqual = (a: string | Uint8Array, b: string | Uint8Array): boolean => {
  const left = bytesOf(a);
  const right = bytesOf(b);
  let difference = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    difference |= (left[index] ?? 0) ^ (right[index] ?? 0);
  }
  return difference === 0;
};
