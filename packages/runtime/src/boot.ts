import { LOAD_TYPE, type AppEnvironment, type LoadMessage } from '@olibia-internal/protocol';
import type { PortLike } from './bridge';
import { installSdkGlobal, type OlibiaSdkGlobal } from './global';
import { createRuntime, type Runtime } from './runtime';
import { messageOf } from './shared/errors';

// ── El arranque ─────────────────────────────────────────────────────────────
//
// Lo primero que llega por el puerto es el código de la app y su ambiente.
// El runtime deja listo el global del SDK, evalúa el código, junta los
// lugares que la app registró y avisa `ready`. Si el código no carga, avisa
// `load_error` en vez de caerse.

export type ConsoleMethod = 'log' | 'info' | 'warn' | 'error';

export type ConsoleLike = Record<ConsoleMethod, (...values: unknown[]) => void>;

export interface BootOptions {
  /** Evalúa el código de la app. En el Worker es una URL de blob con `importScripts`. */
  evaluate: (bundle: ArrayBuffer, sdk: OlibiaSdkGlobal) => void;
  /** En desarrollo, lo que la app escribe en esta consola llega también a la de Olibia. */
  console?: ConsoleLike;
  requestTimeoutMs?: number;
  hiddenBufferOps?: number;
  onDispose?: () => void;
}

export interface BootHandle {
  /** El runtime, una vez que llegó el código de la app. */
  runtime(): Runtime | null;
  dispose(): void;
}

const MAX_LOG_LENGTH = 2000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isArrayBuffer = (value: unknown): value is ArrayBuffer =>
  Object.prototype.toString.call(value) === '[object ArrayBuffer]';

const environmentOf = (value: unknown): AppEnvironment | null => {
  if (!isRecord(value)) return null;
  const { theme, locale } = value;
  if ((theme !== 'light' && theme !== 'dark') || typeof locale !== 'string') return null;
  return { theme, locale };
};

/** El mensaje de carga, si tiene la forma del protocolo. */
export const parseLoadMessage = (data: unknown): LoadMessage | null => {
  if (!isRecord(data) || data.type !== LOAD_TYPE || !isArrayBuffer(data.bundle)) return null;
  const environment = environmentOf(data.environment);
  if (!environment) return null;
  return { type: LOAD_TYPE, bundle: data.bundle, environment, dev: data.dev === true };
};

const textOfLog = (values: readonly unknown[]): string => {
  const text = values
    .map(value => {
      if (typeof value === 'string') return value;
      if (value instanceof Error) return value.stack ?? value.message;
      try {
        return JSON.stringify(value) ?? String(value);
      } catch {
        return String(value);
      }
    })
    .join(' ');
  return text.length > MAX_LOG_LENGTH ? `${text.slice(0, MAX_LOG_LENGTH - 1)}…` : text;
};

/** Copia a Olibia lo que se escribe en una consola. Devuelve cómo dejarla como estaba. */
export const forwardConsole = (
  target: ConsoleLike,
  send: (level: 'info' | 'warn' | 'error', message: string) => void
): (() => void) => {
  const methods: ConsoleMethod[] = ['log', 'info', 'warn', 'error'];
  const originals = new Map(methods.map(method => [method, target[method]] as const));
  for (const method of methods) {
    const original = target[method];
    target[method] = (...values: unknown[]) => {
      original.apply(target, values);
      try {
        send(method === 'warn' || method === 'error' ? method : 'info', textOfLog(values));
      } catch {
        // Un aviso que no pudo salir no puede romper a la app.
      }
    };
  }
  return () => {
    for (const [method, original] of originals) target[method] = original;
  };
};

export const bootRuntime = (port: PortLike, options: BootOptions): BootHandle => {
  let runtime: Runtime | null = null;
  let cleanups: (() => void)[] = [];
  let disposed = false;

  const cleanup = (): void => {
    for (const run of cleanups) run();
    cleanups = [];
  };

  port.onmessage = event => {
    const load = parseLoadMessage(event.data);
    // Hasta que llega la carga, cualquier otra cosa se ignora.
    if (!load || runtime || disposed) return;

    const current = createRuntime(port, {
      environment: load.environment,
      dev: load.dev,
      ...(options.requestTimeoutMs !== undefined ? { requestTimeoutMs: options.requestTimeoutMs } : {}),
      ...(options.hiddenBufferOps !== undefined ? { hiddenBufferOps: options.hiddenBufferOps } : {}),
      onDispose: () => {
        disposed = true;
        cleanup();
        options.onDispose?.();
      }
    });
    runtime = current;
    cleanups.push(installSdkGlobal(current.sdk));
    if (load.dev && options.console) cleanups.push(forwardConsole(options.console, current.log));

    try {
      options.evaluate(load.bundle, current.sdk);
    } catch (error) {
      current.loadError(messageOf(error));
      return;
    }
    if (!current.registry.registered) {
      current.loadError('El código de la app cargó, pero no registró ningún lugar.');
      return;
    }
    current.ready();
  };

  return {
    runtime: () => runtime,
    dispose: () => {
      if (disposed) return;
      if (runtime) {
        runtime.dispose();
      } else {
        disposed = true;
        port.onmessage = null;
        port.close();
        cleanup();
      }
    }
  };
};
