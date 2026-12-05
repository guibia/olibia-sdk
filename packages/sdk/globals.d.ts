// Los globales que existen para el código de una app dentro de Olibia.
//
// La app corre en un Worker sin DOM, sin almacenamiento y con la red
// bloqueada. Este archivo declara lo poco que sí hay. Se usa en el
// `tsconfig.json` de la app, con `"lib": ["ES2022"]` y
// `"types": ["olibia/globals"]`: así `document`, `window`, `process`,
// `localStorage` o el `fetch` global fallan al compilar, y no al abrir la app.
//
// Para salir a la red: `fetch` de `olibia/client`, a un host declarado.

interface OlibiaConsole {
  log(...data: unknown[]): void;
  info(...data: unknown[]): void;
  warn(...data: unknown[]): void;
  error(...data: unknown[]): void;
  debug(...data: unknown[]): void;
}

/** En `olibia dev`, lo que se escribe acá llega también a la consola de Olibia. */
declare var console: OlibiaConsole;

declare function setTimeout(handler: () => void, timeout?: number): number;
declare function clearTimeout(id: number | undefined): void;
declare function setInterval(handler: () => void, timeout?: number): number;
declare function clearInterval(id: number | undefined): void;
declare function queueMicrotask(callback: () => void): void;
declare function structuredClone<T>(value: T): T;

interface OlibiaCrypto {
  randomUUID(): `${string}-${string}-${string}-${string}-${string}`;
  getRandomValues<T extends Uint8Array | Uint16Array | Uint32Array>(array: T): T;
}

declare var crypto: OlibiaCrypto;

interface OlibiaPerformance {
  now(): number;
}

declare var performance: OlibiaPerformance;

declare class URLSearchParams {
  constructor(init?: string | Record<string, string> | [string, string][]);
  append(name: string, value: string): void;
  delete(name: string): void;
  get(name: string): string | null;
  getAll(name: string): string[];
  has(name: string): boolean;
  set(name: string, value: string): void;
  toString(): string;
}

declare class URL {
  constructor(url: string, base?: string | URL);
  readonly origin: string;
  readonly searchParams: URLSearchParams;
  hash: string;
  host: string;
  hostname: string;
  href: string;
  pathname: string;
  port: string;
  protocol: string;
  search: string;
  toString(): string;
}

declare class TextEncoder {
  encode(input?: string): Uint8Array;
}

declare class TextDecoder {
  constructor(label?: string);
  decode(input?: ArrayBuffer | ArrayBufferView): string;
}
