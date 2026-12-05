import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, rmSync, watch, writeFileSync, type FSWatcher } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sanitizeJson, type JsonValue } from '@olibia-internal/protocol';
import { compileProject } from '../build/build';
import { bundleServer } from '../build/bundle';
import { hasErrors, issueOf, sortIssues, type Issue } from '../issues';
import type { AppConfig } from '../project/config';
import { CONFIG_FILE, SOURCE_DIR, WORK_DIR, toPosix } from '../project/paths';
import { performSignedFetch } from './egress';
import { ENV_FILES, bindEnv } from './env';
import { lastDevPort, loadPairingCode, saveDevState } from './pairing';
import { DEFAULT_DEV_PORT, startDevServer, type DevBuildState, type DevServer, type ServerCallOutcome } from './server';
import { installServerRuntime, userOfContext } from './server-runtime';

// ── Una sesión de `olibia dev` ──────────────────────────────────────────────
//
// Compila la app, la sirve en local y vuelve a compilar cuando cambia un
// archivo. Las funciones de servidor y las llamadas firmadas corren acá, en
// la máquina de quien programa.

export type DevEvent =
  | { type: 'build'; ok: true; buildId: string; changed: boolean; durationMs: number; extensions: number; pages: number; serverFunctions: number; trigger: string | null }
  | { type: 'build'; ok: false; issues: Issue[]; durationMs: number; trigger: string | null }
  | { type: 'server-call'; fn: string; durationMs: number; error: string | null }
  | { type: 'fetch'; url: string; status: number | null; durationMs: number; error: string | null }
  | { type: 'origin-rejected'; origin: string };

export interface DevOptions {
  root: string;
  port?: number;
  origins?: readonly string[];
  publicUrl?: string | null;
  /** Vigilar los archivos y recompilar. Por defecto, sí. */
  watch?: boolean;
  onEvent?: (event: DevEvent) => void;
  /** Para las pruebas: el `fetch` con que salen las llamadas firmadas. */
  fetchImpl?: typeof fetch;
}

export interface DevSession {
  port: number;
  code: string;
  /** `http://localhost:<puerto>` o la dirección del túnel. */
  origin: string;
  /** La dirección que se pega en Olibia: el origen más el código. */
  url: string;
  state(): DevBuildState;
  /** Compila ahora. Lo usan las pruebas; en uso normal lo dispara el vigilante. */
  rebuild(trigger?: string | null): Promise<void>;
  close(): Promise<void>;
}

const SERVER_DIR = 'dev';
const SERVER_TIMEOUT_MS = 30_000;
const DEBOUNCE_MS = 80;
const WATCHED_FILES = new Set<string>([CONFIG_FILE, 'package.json', 'tsconfig.json', ...ENV_FILES]);

type ServerFunction = (...args: JsonValue[]) => unknown;

const shortHash = (value: string | Uint8Array): string => createHash('sha256').update(value).digest('hex').slice(0, 16);

const isRelevantChange = (file: string): boolean => {
  const path = toPosix(file);
  return WATCHED_FILES.has(path) || path.startsWith(`${SOURCE_DIR}/`);
};

export const startDev = async (options: DevOptions): Promise<DevSession> => {
  const root = resolve(options.root);
  const emit = options.onEvent ?? (() => undefined);
  const env = bindEnv(root);
  const serverRuntime = installServerRuntime();
  const serverDir = join(root, WORK_DIR, SERVER_DIR);

  let state: DevBuildState = { slug: null, version: null, buildId: null, ok: false, issues: [], manifestJson: null, client: null };
  let config: AppConfig | null = null;
  let functions: Record<string, ServerFunction> = {};
  let serverHash = '';
  let server: DevServer | null = null;

  /** Carga el módulo de las funciones de servidor. Cada compilación va a un archivo nuevo: Node no vuelve a leer uno ya importado. */
  const loadServerFunctions = async (code: Uint8Array): Promise<Record<string, ServerFunction>> => {
    mkdirSync(serverDir, { recursive: true });
    writeFileSync(join(root, WORK_DIR, '.gitignore'), '*\n');
    const hash = shortHash(code);
    const file = join(serverDir, `server-${hash}.mjs`);
    for (const name of readdirSync(serverDir)) {
      if (name !== `server-${hash}.mjs`) rmSync(join(serverDir, name), { force: true });
    }
    writeFileSync(file, code);
    const module = (await import(pathToFileURL(file).href)) as { functions?: Record<string, unknown> };
    const loaded: Record<string, ServerFunction> = {};
    for (const [name, value] of Object.entries(module.functions ?? {})) {
      if (typeof value === 'function') loaded[name] = value as ServerFunction;
    }
    return loaded;
  };

  let building: Promise<void> | null = null;
  let queued: { trigger: string | null } | null = null;

  const buildOnce = async (trigger: string | null): Promise<void> => {
    const started = Date.now();
    env.reload();
    const issues: Issue[] = [];
    try {
      const compilation = await compileProject(root, { mode: 'development' });
      issues.push(...compilation.issues);
      const { project, client, manifestJson } = compilation;
      let nextFunctions: Record<string, ServerFunction> = {};
      let nextServerHash = '';
      if (!hasErrors(issues) && project.discovery.serverFunctions.length > 0) {
        const bundled = await bundleServer({ root, discovery: project.discovery, mode: 'development' });
        issues.push(...bundled.issues);
        if (bundled.code) {
          nextServerHash = shortHash(bundled.code);
          try {
            nextFunctions = nextServerHash === serverHash ? functions : await loadServerFunctions(bundled.code);
          } catch (error) {
            const reason = error instanceof Error ? error.message : String(error);
            issues.push(issueOf('server_load_failed', `Las funciones de servidor fallaron al cargarse: ${reason}`));
          }
        }
      }
      if (hasErrors(issues) || !client || manifestJson === null) {
        // Se sigue sirviendo la última compilación buena, con los problemas a la vista.
        state = { ...state, ok: false, issues: sortIssues(issues) };
        emit({ type: 'build', ok: false, issues: state.issues, durationMs: Date.now() - started, trigger });
        return;
      }
      config = project.config;
      serverRuntime.setConnections(project.config?.connections ?? []);
      functions = nextFunctions;
      serverHash = nextServerHash;
      const buildId = `b_${shortHash(`${manifestJson}\n${serverHash}`)}`;
      const changed = buildId !== state.buildId;
      state = {
        slug: project.slug,
        version: project.version,
        buildId,
        ok: true,
        issues: sortIssues(issues),
        manifestJson,
        client: client.code
      };
      emit({
        type: 'build',
        ok: true,
        buildId,
        changed,
        durationMs: Date.now() - started,
        extensions: project.discovery.extensions.length,
        pages: project.discovery.pages.length,
        serverFunctions: project.discovery.serverFunctions.length,
        trigger
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      state = { ...state, ok: false, issues: [issueOf('build_crashed', message)] };
      emit({ type: 'build', ok: false, issues: state.issues, durationMs: Date.now() - started, trigger });
    }
  };

  // Después de cerrar no se compila más: la carpeta del proyecto puede no existir ya.
  let closed = false;

  /** Una compilación a la vez: lo que cambie mientras tanto dispara otra al terminar. */
  const rebuild = (trigger: string | null = null): Promise<void> => {
    if (closed) return Promise.resolve();
    if (building) {
      queued = { trigger };
      return building;
    }
    building = (async () => {
      let next: { trigger: string | null } | null = { trigger };
      while (next && !closed) {
        queued = null;
        await buildOnce(next.trigger);
        if (!closed) server?.publish();
        next = queued;
      }
    })().finally(() => {
      building = null;
    });
    return building;
  };

  const callServerFunction = async (name: string, args: JsonValue[], context?: unknown): Promise<ServerCallOutcome> => {
    const fn = Object.hasOwn(functions, name) ? functions[name] : undefined;
    if (!fn) {
      return {
        ok: false,
        httpStatus: 404,
        code: 'not_found',
        detail: 'unknown_function',
        message: `No hay una función de servidor llamada \`${name}\`. El nombre es la ruta del archivo desde \`src/\`, sin \`.server.ts\`.`
      };
    }
    const cleanArgs = sanitizeJson(args);
    if (!Array.isArray(cleanArgs)) {
      return { ok: false, httpStatus: 400, code: 'invalid', detail: 'invalid_args', message: 'Los argumentos de una función de servidor tienen que ser JSON.' };
    }
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error('function_timeout')), SERVER_TIMEOUT_MS);
      });
      const call = (): Promise<unknown> => serverRuntime.run({ user: userOfContext(context) }, async () => fn(...cleanArgs));
      const value = await Promise.race([call(), timeout]);
      const durationMs = Date.now() - started;
      const result = value === undefined ? null : sanitizeJson(value);
      if (result === undefined) {
        const message = 'La función devolvió algo que no es JSON: solo cruzan textos, números, listas y objetos simples.';
        emit({ type: 'server-call', fn: name, durationMs, error: message });
        return { ok: true, error: { name: 'TypeError', message }, durationMs };
      }
      emit({ type: 'server-call', fn: name, durationMs, error: null });
      return { ok: true, result, durationMs };
    } catch (error) {
      const durationMs = Date.now() - started;
      if (error instanceof Error && error.message === 'function_timeout') {
        emit({ type: 'server-call', fn: name, durationMs, error: 'tardó más de 30 s' });
        return { ok: false, httpStatus: 504, code: 'timeout', detail: 'function_timeout', message: 'La función tardó más de 30 s.' };
      }
      const failure = {
        name: error instanceof Error ? error.name : 'Error',
        message: error instanceof Error ? error.message : String(error)
      };
      emit({ type: 'server-call', fn: name, durationMs, error: failure.message });
      // Un error de la función vuelve como dato, igual que en Olibia: no es un fallo del servidor.
      return { ok: true, error: failure, durationMs };
    } finally {
      clearTimeout(timer);
    }
  };

  const signedFetch = async (payload: unknown) => {
    const started = Date.now();
    const url = typeof payload === 'object' && payload !== null ? String((payload as { url?: unknown }).url ?? '') : '';
    const outcome = await performSignedFetch(payload, {
      permittedHosts: config?.permittedHosts.fetch ?? [],
      connections: config?.connections ?? [],
      env: process.env,
      ...(state.slug ? { identity: { appId: state.slug } } : {}),
      ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {})
    });
    emit({
      type: 'fetch',
      url,
      status: outcome.ok ? outcome.status : null,
      durationMs: Date.now() - started,
      error: outcome.ok ? null : outcome.message
    });
    return outcome;
  };

  await rebuild(null);

  const code = loadPairingCode(root);
  server = await startDevServer(
    { state: () => state, callServerFunction, signedFetch },
    {
      code,
      port: options.port ?? lastDevPort(root) ?? DEFAULT_DEV_PORT,
      strictPort: options.port !== undefined && options.port !== 0,
      ...(options.origins ? { origins: options.origins } : {}),
      publicUrl: options.publicUrl ?? null,
      onRejectedOrigin: origin => emit({ type: 'origin-rejected', origin })
    }
  );
  if (options.port !== 0) saveDevState(root, { code, port: server.port });

  // `src/` se vigila entero; de la raíz, solo los archivos sueltos (config, package.json, .env).
  const watchers: FSWatcher[] = [];
  let debounce: ReturnType<typeof setTimeout> | null = null;
  const onChange = (file: string): void => {
    if (closed || !isRelevantChange(file)) return;
    if (debounce) clearTimeout(debounce);
    debounce = setTimeout(() => void rebuild(toPosix(file)), DEBOUNCE_MS);
  };
  if (options.watch !== false) {
    const targets: { dir: string; prefix: string; recursive: boolean }[] = [
      { dir: root, prefix: '', recursive: false },
      { dir: join(root, SOURCE_DIR), prefix: `${SOURCE_DIR}/`, recursive: true }
    ];
    for (const target of targets) {
      try {
        const watcher = watch(target.dir, { recursive: target.recursive }, (_event, file) => {
          if (typeof file === 'string') onChange(`${target.prefix}${file}`);
        });
        watcher.on('error', () => undefined);
        watchers.push(watcher);
      } catch {
        // Sin vigilante se sigue sirviendo: los cambios piden reiniciar `olibia dev`.
      }
    }
  }

  const active = server;
  return {
    port: active.port,
    code,
    origin: active.origin,
    url: active.url,
    state: () => state,
    rebuild,
    close: async () => {
      closed = true;
      if (debounce) clearTimeout(debounce);
      for (const watcher of watchers) watcher.close();
      // Una compilación en curso termina antes de soltar el servidor y borrar lo que generó.
      if (building) await building;
      await active.close();
      env.restore();
      serverRuntime.dispose();
      rmSync(serverDir, { recursive: true, force: true });
    }
  };
};
