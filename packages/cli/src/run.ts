import { relative, resolve } from 'node:path';
import { parseArgs, type ParseArgsConfig } from 'node:util';
import { hasClientCode } from './build/build';
import { formatBytes } from './build/bundle';
import { DEFAULT_DEV_PORT } from './dev/server';
import { startDev, type DevEvent } from './dev/session';
import { runDoctor } from './doctor';
import { CliError, EXIT, type Issue } from './issues';
import { loadAppsMcp } from './mcp';
import { isReady, loadProject } from './project/load';
import { findProjectRoot } from './project/paths';
import { cliVersion } from './project/sdk-info';
import {
  API_URL_ENV,
  ApiError,
  DEFAULT_CHECKS_TIMEOUT_MS,
  SDK_PLACE,
  SECRET_ENVIRONMENTS,
  SECRET_LIMITS,
  SERVICES,
  blockingFailures,
  createApiClient,
  deleteSecret,
  findApp,
  findOrCreateApp,
  finishDeviceLogin,
  followLogs,
  getLogs,
  getSelf,
  listSecrets,
  listVersions,
  resolveRemote,
  revokeSession,
  secretNameProblem,
  setSecret,
  startDeviceLogin,
  unavailable,
  uploadVersion,
  versionLabel,
  waitForChecks,
  type RemoteLog,
  type SecretEnvironment
} from './remote/api';
import { clearSession, readSession } from './remote/credentials';
import { ADD_KINDS, addToProject, describeAddKind, type AddKind } from './scaffold/add';
import { initProject } from './scaffold/init';
import { readSecretValue, type StdinLike } from './secret-input';
import {
  banner,
  clock,
  createOutput,
  formatDuration,
  plural,
  printIssues,
  summarizeIssues,
  table,
  type Output,
  type WritableLike
} from './ui';
import { buildApp, validateProject } from './validate/validate';

// ── El comando `olibia` ─────────────────────────────────────────────────────
//
// Esta capa es delgada: lee los argumentos, llama al módulo que hace el
// trabajo y escribe el resultado. Lo que se puede probar vive en los módulos.

export interface RunOptions {
  /** Desde dónde se corre. Por defecto, la carpeta actual. */
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  stdout?: WritableLike;
  stderr?: WritableLike;
  /** De dónde se lee el valor de un secreto. Por defecto, la entrada estándar. */
  stdin?: StdinLike;
  /** Para las pruebas: el `fetch` con que se llama a Olibia. */
  fetch?: typeof fetch;
  /** Para las pruebas: corta un comando que no termina solo (`dev`, `logs --follow`). */
  signal?: AbortSignal;
}

interface Context {
  cwd: string;
  env: NodeJS.ProcessEnv;
  output: Output;
  stdin: StdinLike;
  fetchImpl: typeof fetch;
  signal: AbortSignal | undefined;
}

type Options = NonNullable<ParseArgsConfig['options']>;

interface Parsed {
  values: Record<string, string | boolean | (string | boolean)[] | undefined>;
  positionals: string[];
}

interface Command {
  name: string;
  summary: string;
  usage: string;
  options?: Options;
  /** Las opciones, explicadas, para la ayuda. */
  help?: readonly (readonly [string, string])[];
  notes?: readonly string[];
  run(context: Context, parsed: Parsed): Promise<number>;
}

const COMMON_OPTIONS: Options = {
  help: { type: 'boolean', short: 'h' },
  cwd: { type: 'string', short: 'C' }
};

const JSON_OPTION: Options = { json: { type: 'boolean' } };

const text = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);
const flag = (value: unknown): boolean => value === true;
const list = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : typeof value === 'string' ? [value] : [];

const usageError = (message: string): CliError => new CliError('invalid_arguments', message, EXIT.usage);

const printJson = (output: Output, value: unknown): void => output.raw(`${JSON.stringify(value, null, 2)}\n`);

const rootOf = (context: Context): string => findProjectRoot(context.cwd);

const shown = (context: Context, path: string): string => {
  const rel = relative(context.cwd, path);
  return rel === '' ? '.' : rel.startsWith('..') ? path : rel;
};

/** Con qué se instalan y se corren las cosas, según con qué se llamó al comando. */
const packageManagerOf = (env: NodeJS.ProcessEnv): { install: string; run: string } => {
  const agent = env.npm_config_user_agent ?? '';
  if (agent.startsWith('pnpm')) return { install: 'pnpm install', run: 'pnpm' };
  if (agent.startsWith('yarn')) return { install: 'yarn', run: 'yarn' };
  if (agent.startsWith('bun')) return { install: 'bun install', run: 'bun run' };
  return { install: 'npm install', run: 'npm run' };
};

/** Dónde se enciende el modo desarrollador dentro de Olibia. */
const DEV_MODE_PLACE = `${SDK_PLACE} > Modo desarrollador`;

interface Counts {
  extensions: number;
  pages: number;
  serverFunctions: number;
}

/** Lo que tiene la app, en palabras. Las funciones de servidor se cuentan cuando hay alguna. */
const countsOf = (counts: Counts): string[] => [
  plural(counts.extensions, 'extensión', 'extensiones'),
  plural(counts.pages, 'página', 'páginas'),
  ...(counts.serverFunctions > 0 ? [plural(counts.serverFunctions, 'función de servidor', 'funciones de servidor')] : [])
];

/** «a, b y c». */
const listOf = (parts: readonly string[]): string =>
  parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1] ?? ''}`;

const reportIssues = (context: Context, issues: readonly Issue[]): void => {
  if (issues.length === 0) return;
  printIssues(context.output, issues);
  context.output.line();
};

// ── init ────────────────────────────────────────────────────────────────────

const initCommand: Command = {
  name: 'init',
  summary: 'Crea una app nueva a partir de la plantilla',
  usage: 'olibia init <slug> [--name <nombre>] [--dir <carpeta>]',
  options: { name: { type: 'string' }, dir: { type: 'string' }, ...JSON_OPTION },
  help: [
    ['<slug>', 'Identifica la app: en kebab-case, como `cobranza`. No cambia nunca'],
    ['--name <nombre>', 'El nombre que ve la persona. Por defecto sale del slug'],
    ['--dir <carpeta>', 'Dónde crearla. Por defecto, una carpeta con el slug'],
    ['--json', 'Escribe el resultado como JSON']
  ],
  run: async (context, { values, positionals }) => {
    const [slug] = positionals;
    if (!slug) throw usageError('Falta el slug de la app: `olibia init <slug>`, como `olibia init cobranza`.');
    const json = flag(values.json);
    const { output } = context;
    if (!json) banner(output, 'Apps dentro de Olibia, con React y TypeScript.');
    const result = initProject(context.cwd, { slug, name: text(values.name), dir: text(values.dir) }, context.env);
    if (json) {
      printJson(output, { ok: true, root: result.root, slug: result.slug, name: result.name, files: result.files });
      return EXIT.ok;
    }
    const manager = packageManagerOf(context.env);
    const { bold, dim } = output.paint;
    output.line(`  La app ${bold(`«${result.name}»`)} quedó en ${bold(shown(context, result.root))}.`);
    output.line();
    output.line('  Para empezar:');
    output.line(`    cd ${shown(context, result.root)}`);
    output.line(`    ${manager.install}`);
    output.line(`    ${manager.run} dev`);
    output.line();
    output.line(dim('  `dev` sirve la app en tu máquina. Para verla dentro de Olibia, ve a'));
    output.line(dim(`  ${DEV_MODE_PLACE} y pega la dirección que muestra la terminal.`));
    output.line();
    return EXIT.ok;
  }
};

// ── add ─────────────────────────────────────────────────────────────────────

const addCommand: Command = {
  name: 'add',
  summary: 'Agrega una extensión, una página o los ajustes',
  usage: 'olibia add <tipo> [id] [--label <texto>] [--objects <a,b>]',
  options: { label: { type: 'string' }, objects: { type: 'string' }, ...JSON_OPTION },
  help: [
    ['<tipo>', ADD_KINDS.join(', ')],
    ['[id]', 'El id de la extensión o el slug de la página, en kebab-case'],
    ['--label <texto>', 'El nombre que ve la persona. Por defecto sale del id'],
    ['--objects <a,b>', 'Los objetos donde aparece, separados por coma. Sin esto, en todos'],
    ['--json', 'Escribe el resultado como JSON']
  ],
  notes: ADD_KINDS.map(kind => `${kind.padEnd(20)}${describeAddKind(kind)}`),
  run: async (context, { values, positionals }) => {
    const [kind, id] = positionals;
    if (!kind) throw usageError(`Falta el tipo: \`olibia add <tipo> [id]\`. Los tipos son: ${ADD_KINDS.join(', ')}.`);
    const objects = text(values.objects)
      ?.split(',')
      .map(item => item.trim())
      .filter(item => item !== '');
    const result = addToProject(rootOf(context), { kind: kind as AddKind, id, label: text(values.label), objects });
    if (flag(values.json)) {
      printJson(context.output, { ok: true, ...result });
      return EXIT.ok;
    }
    const { output } = context;
    output.line();
    for (const file of result.files) output.line(`  ${output.paint.green('+')} ${file}`);
    output.line();
    output.line(`  Listo. Cuando termines de editar, corre ${output.paint.bold('olibia validate')}.`);
    output.line();
    return EXIT.ok;
  }
};

// ── validate y build ────────────────────────────────────────────────────────

const validateCommand: Command = {
  name: 'validate',
  summary: 'Revisa carpetas, configuración, tipos y reglas de diseño',
  usage: 'olibia validate [--json] [--no-typecheck]',
  options: { 'no-typecheck': { type: 'boolean' }, ...JSON_OPTION },
  help: [
    ['--json', 'Escribe `{ ok, issues }` como JSON, para CI y para agentes'],
    ['--no-typecheck', 'No revisa los tipos con TypeScript']
  ],
  notes: ['Termina con código 1 si hay algún error. Los avisos no hacen fallar.'],
  run: async (context, { values }) => {
    const result = await validateProject(rootOf(context), { typecheck: !flag(values['no-typecheck']) });
    const { output } = context;
    if (flag(values.json)) {
      printJson(output, { ok: result.ok, issues: result.issues });
      return result.ok ? EXIT.ok : EXIT.failed;
    }
    reportIssues(context, result.issues);
    const { discovery } = result.compilation.project;
    if (result.ok) {
      const counts = listOf(
        countsOf({
          extensions: discovery.extensions.length,
          pages: discovery.pages.length,
          serverFunctions: discovery.serverFunctions.length
        })
      );
      const warnings = result.issues.length > 0 ? `, con ${summarizeIssues(result.issues)}` : '';
      output.line(`  ${output.paint.green('Todo en orden')}: ${counts}${warnings}.`);
    } else {
      output.line(`  ${output.paint.red('La app no pasa la validación')}: ${summarizeIssues(result.issues)}.`);
    }
    output.line();
    return result.ok ? EXIT.ok : EXIT.failed;
  }
};

const buildCommand: Command = {
  name: 'build',
  summary: 'Valida y genera el archivo .olibia',
  usage: 'olibia build [--json] [--no-typecheck]',
  options: { 'no-typecheck': { type: 'boolean' }, ...JSON_OPTION },
  help: [
    ['--json', 'Escribe el resultado como JSON'],
    ['--no-typecheck', 'No revisa los tipos con TypeScript']
  ],
  notes: [
    'El paquete queda en `dist/<slug>-<versión>.olibia`.',
    'La `version` de `package.json` es tu propia etiqueta de la app. Olibia numera cada subida por su cuenta.'
  ],
  run: async (context, { values }) => {
    const result = await buildApp(rootOf(context), { typecheck: !flag(values['no-typecheck']) });
    const { output } = context;
    if (flag(values.json)) {
      printJson(output, {
        ok: result.ok,
        issues: result.issues,
        package:
          result.ok && result.packagePath && result.packageBytes
            ? { path: result.packagePath, bytes: result.packageBytes.byteLength }
            : null,
        manifest: result.ok ? result.manifest : null
      });
      return result.ok ? EXIT.ok : EXIT.failed;
    }
    reportIssues(context, result.issues);
    if (!result.ok || !result.packagePath || !result.packageBytes || !result.manifest) {
      output.line(`  ${output.paint.red('No se generó el paquete')}: ${summarizeIssues(result.issues)}.`);
      output.line();
      return EXIT.failed;
    }
    const { manifest } = result;
    output.line(
      `  ${output.paint.green('Paquete listo')}: ${output.paint.bold(shown(context, result.packagePath))} (${formatBytes(result.packageBytes.byteLength)})`
    );
    output.line(
      output.paint.dim(
        `  ${[
          `${manifest.name} ${manifest.version}`,
          ...countsOf({
            extensions: manifest.extensions.length,
            pages: manifest.pages.length,
            serverFunctions: manifest.server?.functions.length ?? 0
          }),
          ...(manifest.bundle
            ? [`código ${formatBytes(manifest.bundle.bytes)}`, `sha256 ${manifest.bundle.sha256.slice(0, 12)}`]
            : ['sin interfaz: usa la API con sus credenciales'])
        ].join(' · ')}`
      )
    );
    output.line();
    output.line(`  Para subirlo: en Olibia, ${SDK_PLACE}.`);
    output.line();
    return EXIT.ok;
  }
};

// ── dev ─────────────────────────────────────────────────────────────────────

const parsePort = (value: string | undefined): number | undefined => {
  if (value === undefined) return undefined;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw usageError('`--port` es un número de puerto, como `--port 4747`.');
  return port;
};

const parsePublicUrl = (value: string | undefined): string | null => {
  if (value === undefined) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw usageError('`--public-url` es la dirección https de tu túnel, como `--public-url https://mi-app.example.dev`.');
  }
  if (url.protocol !== 'https:' || (url.pathname !== '/' && url.pathname !== '')) {
    throw usageError('`--public-url` tiene que ser https y sin ruta: solo `https://host`.');
  }
  return url.origin;
};

const parseOrigins = (values: readonly string[], env: NodeJS.ProcessEnv): string[] => {
  const all = [...values, ...(env.OLIBIA_APP_ORIGIN ?? '').split(',')].map(item => item.trim()).filter(item => item !== '');
  return all.map(item => {
    try {
      return new URL(item).origin;
    } catch {
      throw usageError(`\`${item}\` no es un origen. Va como \`https://tu-olibia.example.com\`.`);
    }
  });
};

const waitForStop = (signal: AbortSignal | undefined): Promise<void> =>
  new Promise(resolvePromise => {
    const stop = (): void => {
      process.off('SIGINT', stop);
      process.off('SIGTERM', stop);
      resolvePromise();
    };
    if (signal) {
      if (signal.aborted) return void resolvePromise();
      signal.addEventListener('abort', stop, { once: true });
    }
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  });

const devCommand: Command = {
  name: 'dev',
  summary: 'Sirve la app en local para probarla en Olibia',
  usage: 'olibia dev [--port <n>] [--origin <url>] [--public-url <https url>]',
  options: {
    port: { type: 'string', short: 'p' },
    origin: { type: 'string', multiple: true },
    'public-url': { type: 'string' }
  },
  help: [
    ['-p, --port <n>', `El puerto. Por defecto ${DEFAULT_DEV_PORT}; si está ocupado, el siguiente libre`],
    ['--origin <url>', 'Otro origen de Olibia que puede conectarse. Se puede repetir'],
    ['--public-url <url>', 'La dirección https de tu propio túnel, si el navegador bloquea `localhost`']
  ],
  notes: [
    'Las funciones `*.server.ts` y las llamadas firmadas corren en tu máquina.',
    'Los secretos de desarrollo van en `.env.local`.'
  ],
  run: async (context, { values }) => {
    const { output } = context;
    const { bold, dim, green, red, yellow } = output.paint;
    const stamp = (): string => dim(clock());

    const onEvent = (event: DevEvent): void => {
      if (event.type === 'build') {
        if (event.ok) {
          const what = event.trigger ? `Cambió ${event.trigger}` : 'Compilado';
          const tail = event.changed ? countsOf(event).join(', ') : 'sin cambios para Olibia';
          output.line(`  ${stamp()}  ${green(what)} ${dim(`· ${formatDuration(event.durationMs)} · ${tail}`)}`);
        } else {
          output.line(`  ${stamp()}  ${red('No compila')}${event.trigger ? dim(` · cambió ${event.trigger}`) : ''}`);
          printIssues(output, event.issues);
          output.line();
          output.line(dim('  Olibia sigue mostrando la última versión que compiló.'));
        }
      } else if (event.type === 'server-call') {
        const status = event.error ? red(`falló: ${event.error}`) : dim(formatDuration(event.durationMs));
        output.line(`  ${stamp()}  función ${bold(event.fn)} · ${status}`);
      } else if (event.type === 'fetch') {
        const status = event.error ? red(event.error) : dim(`${event.status ?? ''} · ${formatDuration(event.durationMs)}`);
        output.line(`  ${stamp()}  salida ${event.url} · ${status}`);
      } else {
        output.line(`  ${stamp()}  ${yellow('Se rechazó un pedido de')} ${event.origin}`);
        output.line(dim(`            Si es tu Olibia, reinicia con \`olibia dev --origin ${event.origin}\`.`));
      }
    };

    const root = rootOf(context);
    const port = parsePort(text(values.port));
    // Una app sin interfaz no tiene nada que mostrar dentro de Olibia: no hay sesión que abrir.
    const preview = await loadProject(root);
    if (isReady(preview) && !hasClientCode(preview)) {
      output.line();
      output.line(`  ${bold(preview.config.name)} no tiene interfaz: usa la API desde su propio servidor.`);
      output.line(dim('  No hay nada que ver dentro de Olibia en desarrollo.'));
      output.line(dim('  Revisa la app con `olibia validate` y empaquétala con `olibia build`.'));
      output.line();
      return EXIT.ok;
    }
    // La primera compilación se cuenta después del encabezado, con el estado de la sesión.
    let started = false;
    const session = await startDev({
      root,
      ...(port === undefined ? {} : { port }),
      origins: parseOrigins(list(values.origin), context.env),
      publicUrl: parsePublicUrl(text(values['public-url'])),
      onEvent: event => {
        if (started) onEvent(event);
      }
    });

    const state = session.state();
    output.line();
    output.line(`  ${bold('olibia dev')}${state.slug ? dim(` · ${state.slug} ${state.version ?? ''}`) : ''}`);
    output.line();
    output.line(`  Dirección   ${bold(session.url)}`);
    output.line(`  Código      ${bold(session.code)}`);
    output.line();
    output.line(dim(`  En Olibia: ${DEV_MODE_PLACE}.`));
    output.line(dim('  Pega la dirección, o escribe el código. Para salir, Ctrl+C.'));
    output.line();
    started = true;
    if (state.ok) {
      output.line(`  ${stamp()}  ${green('Compilado')} ${dim('· esperando cambios')}`);
    } else {
      output.line(`  ${stamp()}  ${red('No compila')}`);
      printIssues(output, state.issues);
      output.line();
    }

    await waitForStop(context.signal);
    await session.close();
    output.line();
    output.line(dim('  Servidor de desarrollo detenido.'));
    return EXIT.ok;
  }
};

// ── version ─────────────────────────────────────────────────────────────────

const readyProject = async (context: Context) => {
  const project = await loadProject(rootOf(context));
  if (!isReady(project)) {
    reportIssues(context, project.issues);
    throw new CliError('project_invalid', 'El proyecto tiene errores. Corre `olibia validate` para verlos todos.');
  }
  return project;
};

/** Cuánto espera `--wait`, en milisegundos. Se pide en segundos. */
const parseTimeout = (value: string | undefined): number => {
  if (value === undefined) return DEFAULT_CHECKS_TIMEOUT_MS;
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds < 0) throw usageError('`--timeout` es una cantidad de segundos, como `--timeout 120`.');
  return Math.round(seconds * 1000);
};

const versionCreate = async (context: Context, values: Parsed['values']): Promise<number> => {
  const { output } = context;
  const json = flag(values.json);
  const bump = text(values.bump) ?? 'minor';
  if (bump !== 'minor' && bump !== 'major') throw usageError('`--bump` es `minor` o `major`.');
  // Primero se mira si hay a dónde subir: no tiene sentido compilar para nada.
  const target = resolveRemote(SERVICES.versions, { token: text(values.token), env: context.env });
  const client = createApiClient(target, context.fetchImpl);
  const timeoutMs = parseTimeout(text(values.timeout));

  const build = await buildApp(rootOf(context), { typecheck: !flag(values['no-typecheck']) });
  if (!build.ok || !build.manifest || (build.manifest.bundle !== null && !build.client)) {
    if (json) printJson(output, { ok: false, issues: build.issues, version: null, checks: null });
    else {
      reportIssues(context, build.issues);
      output.line(`  ${output.paint.red('No se subió nada')}: la app no pasa la validación.`);
    }
    return EXIT.failed;
  }
  const { manifest } = build;
  const app = await findOrCreateApp(client, { slug: manifest.slug, name: manifest.name });
  const version = await uploadVersion(
    client,
    { appId: app.id, manifest, client: build.client?.code ?? null, bump },
    context.fetchImpl
  );
  const label = versionLabel(version);
  if (!json) output.line(`  Versión ${output.paint.bold(label)} de ${manifest.name} subida.`);
  if (!flag(values.wait)) {
    if (json) printJson(output, { ok: true, issues: build.issues, version: label, checks: null });
    else output.line(output.paint.dim('  Los chequeos corren en Olibia. Con `--wait`, el comando espera su resultado.'));
    return EXIT.ok;
  }

  const checks = await waitForChecks(client, app.id, version, { timeoutMs });
  // Que no terminen a tiempo no es un chequeo que falla: la versión quedó subida y siguen corriendo.
  const pending = checks.status === 'running';
  const failures = blockingFailures(checks);
  const ok = !pending && checks.status !== 'failed' && failures.length === 0;
  const exitCode = ok ? EXIT.ok : pending ? EXIT.pending : EXIT.failed;
  if (json) {
    printJson(output, { ok, issues: build.issues, version: label, checks });
    return exitCode;
  }
  if (pending) {
    output.line();
    output.line(`  ${output.paint.yellow('Los chequeos no terminaron a tiempo.')} La versión ${label} quedó subida y siguen corriendo.`);
    output.line(output.paint.dim(`  Su resultado está en Olibia, en ${SDK_PLACE}.`));
    return exitCode;
  }
  output.line();
  for (const check of checks.checks) {
    const mark =
      check.status === 'passed'
        ? output.paint.green('ok    ')
        : check.status === 'failed'
          ? output.paint.red('falló ')
          : output.paint.yellow('aviso ');
    output.line(`    ${mark} ${check.key}${check.blocking ? '' : output.paint.dim(' (no bloquea)')}`);
    for (const issue of check.issues ?? []) {
      output.line(output.paint.dim(`           ${issue.code}${issue.path ? ` en ${issue.path}` : ''}${issue.message ? `: ${issue.message}` : ''}`));
    }
  }
  output.line();
  output.line(
    ok
      ? `  ${output.paint.green('Los chequeos pasaron.')} La versión ${label} quedó lista para aprobar o publicar en Olibia.`
      : `  ${output.paint.red('Algún chequeo que bloquea falló.')} Corrige y sube otra versión.`
  );
  return exitCode;
};

const versionList = async (context: Context, values: Parsed['values']): Promise<number> => {
  const { output } = context;
  const target = resolveRemote(SERVICES.versions, { token: text(values.token), env: context.env });
  const client = createApiClient(target, context.fetchImpl);
  const project = await readyProject(context);
  const app = await findApp(client, project.slug);
  const versions = app ? await listVersions(client, app.id) : [];
  if (flag(values.json)) {
    printJson(output, { ok: true, versions });
    return EXIT.ok;
  }
  if (versions.length === 0) {
    output.line(`  ${project.config.name} todavía no tiene versiones en Olibia. La primera se sube con \`olibia version create\`.`);
    return EXIT.ok;
  }
  const rows = [
    ['Versión', 'Estado', 'Activa', 'Creada'],
    ...versions.map(item => [versionLabel(item.version), item.publication_status, item.is_active ? 'sí' : '', item.created_at])
  ];
  output.line();
  for (const row of table(rows)) output.line(row);
  output.line();
  return EXIT.ok;
};

const versionCommand: Command = {
  name: 'version',
  summary: 'Sube una versión o lista las que hay',
  usage: 'olibia version create [--wait] [--timeout <segundos>] [--bump minor|major] [--no-typecheck] [--token <token>]\n  olibia version list [--token <token>]',
  options: {
    wait: { type: 'boolean' },
    timeout: { type: 'string' },
    bump: { type: 'string' },
    token: { type: 'string' },
    'no-typecheck': { type: 'boolean' },
    ...JSON_OPTION
  },
  help: [
    ['create', 'Valida, compila y sube una versión nueva'],
    ['list', 'Lista las versiones de la app'],
    ['--wait', 'Espera los chequeos automáticos de Olibia'],
    ['--timeout <segundos>', `Cuánto espera \`--wait\`. Por defecto, ${DEFAULT_CHECKS_TIMEOUT_MS / 1000}`],
    ['--bump <minor|major>', 'Qué número de la subida avanza. Por defecto, `minor`'],
    ['--no-typecheck', 'No revisa los tipos con TypeScript antes de subir'],
    ['--token <token>', 'El token de despliegue. Por defecto, `OLIBIA_DEPLOY_TOKEN` o la sesión de `olibia login`'],
    ['--json', 'Escribe el resultado como JSON']
  ],
  notes: [
    'La `version` de `package.json` es tu propia etiqueta de la app. Olibia numera cada subida por su cuenta (1.4, 1.5...).',
    `Con \`--wait\`, el comando termina con ${EXIT.ok} si los chequeos pasan, con ${EXIT.failed} si falla uno que bloquea y con ${EXIT.pending} si no terminan a tiempo (la versión queda subida).`,
    `Necesita la dirección de la API en \`${API_URL_ENV}\`. Sin ella, termina con ${EXIT.unavailable}.`,
    SERVICES.versions.meanwhile
  ],
  run: async (context, { values, positionals }) => {
    const [action] = positionals;
    if (action === 'create') return versionCreate(context, values);
    if (action === 'list') return versionList(context, values);
    throw usageError('Falta qué hacer con las versiones: `olibia version create` u `olibia version list`.');
  }
};

// ── login, logout, whoami ───────────────────────────────────────────────────

const loginCommand: Command = {
  name: 'login',
  summary: 'Inicia sesión en Olibia desde la terminal',
  usage: 'olibia login',
  notes: [`Necesita la dirección de la API en \`${API_URL_ENV}\`. Sin ella, termina con ${EXIT.unavailable}.`, SERVICES.login.meanwhile],
  run: async context => {
    const { output } = context;
    const apiUrl = context.env[API_URL_ENV]?.trim().replace(/\/+$/, '');
    if (!apiUrl) throw unavailable(SERVICES.login);
    const device = await startDeviceLogin(apiUrl, context.fetchImpl);
    output.line();
    output.line(`  Abre ${output.paint.bold(device.verification_uri_complete ?? device.verification_uri)}`);
    output.line(`  y confirma este código: ${output.paint.bold(device.user_code)}`);
    output.line();
    output.line(output.paint.dim('  Esperando a que aceptes en Olibia...'));
    await finishDeviceLogin(apiUrl, device, { fetchImpl: context.fetchImpl, env: context.env });
    output.line(`  ${output.paint.green('Sesión iniciada.')} \`olibia whoami\` dice con qué cuenta.`);
    output.line();
    return EXIT.ok;
  }
};

const logoutCommand: Command = {
  name: 'logout',
  summary: 'Cierra la sesión de la terminal',
  usage: 'olibia logout',
  run: async context => {
    const session = readSession(context.env);
    if (!session) {
      context.output.line('  No hay una sesión iniciada.');
      return EXIT.ok;
    }
    await revokeSession(session, context.fetchImpl);
    clearSession(context.env);
    context.output.line('  Sesión cerrada.');
    return EXIT.ok;
  }
};

const whoamiCommand: Command = {
  name: 'whoami',
  summary: 'Dice con qué cuenta está la sesión',
  usage: 'olibia whoami [--token <token>] [--json]',
  options: { token: { type: 'string' }, ...JSON_OPTION },
  help: [
    ['--token <token>', 'Un token para consultar. Por defecto, `OLIBIA_DEPLOY_TOKEN` o la sesión de `olibia login`'],
    ['--json', 'Escribe el resultado como JSON']
  ],
  notes: [`Necesita la dirección de la API en \`${API_URL_ENV}\`. Sin ella, termina con ${EXIT.unavailable}.`, SERVICES.session.meanwhile],
  run: async (context, { values }) => {
    const target = resolveRemote(SERVICES.session, { token: text(values.token), env: context.env });
    const self = await getSelf(createApiClient(target, context.fetchImpl));
    if (flag(values.json)) {
      printJson(context.output, { ok: true, ...self });
      return EXIT.ok;
    }
    const who = self.user?.name ?? self.user?.email ?? self.app?.name ?? 'Sesión activa';
    const email = self.user?.name && self.user.email ? ` (${self.user.email})` : '';
    const where = self.workspace?.name ? ` en ${self.workspace.name}` : '';
    context.output.line(`  ${who}${email}${where}`);
    return EXIT.ok;
  }
};

// ── secrets ─────────────────────────────────────────────────────────────────

const ENVIRONMENT_LABEL: Readonly<Record<SecretEnvironment, string>> = { production: 'producción', development: 'desarrollo' };

const parseEnvironment = (value: string | undefined): SecretEnvironment => {
  if (value === undefined) return 'production';
  const found = SECRET_ENVIRONMENTS.find(environment => environment === value);
  if (!found) throw usageError(`\`--env\` es \`${SECRET_ENVIRONMENTS.join('\` o \`')}\`.`);
  return found;
};

/** El nombre de un secreto, ya revisado. `action` es para el mensaje de uso. */
const secretNameOf = (action: string, positionals: readonly string[]): string => {
  const [, name, ...rest] = positionals;
  if (!name) throw usageError(`Falta el nombre del secreto: \`olibia secrets ${action} <NOMBRE>\`.`);
  if (rest.length > 0) {
    throw usageError(
      action === 'set'
        ? 'El valor de un secreto no va en la línea de comandos: quedaría en el historial de la terminal. Pásalo por la entrada estándar (`olibia secrets set NOMBRE < archivo`) o escríbelo cuando el comando lo pida.'
        : `\`olibia secrets ${action}\` recibe un solo nombre.`
    );
  }
  const problem = secretNameProblem(name);
  if (problem) throw usageError(problem);
  return name;
};

/** La app en Olibia. Los secretos son de una app que ya existe ahí. */
const remoteAppOf = async (context: Context, token: string | undefined) => {
  const target = resolveRemote(SERVICES.secrets, { token, env: context.env });
  const client = createApiClient(target, context.fetchImpl);
  const project = await readyProject(context);
  const app = await findApp(client, project.slug);
  if (!app) {
    throw new CliError(
      'app_not_found',
      `${project.config.name} todavía no existe en Olibia. Sube una primera versión con \`olibia version create\` y vuelve a intentarlo.`
    );
  }
  return { client, app, name: project.config.name };
};

const secretsCommand: Command = {
  name: 'secrets',
  summary: 'Define, lista o borra los secretos de la app',
  usage:
    'olibia secrets list [--token <token>]\n  olibia secrets set <NOMBRE> [--env production|development] [--token <token>]\n  olibia secrets delete <NOMBRE> [--token <token>]',
  options: { env: { type: 'string' }, token: { type: 'string' }, ...JSON_OPTION },
  help: [
    ['list', 'Los nombres de los secretos y cuándo cambiaron. El valor nunca se muestra'],
    ['set <NOMBRE>', 'Define o reemplaza un secreto. El valor se lee de la entrada estándar, o se escribe sin que se vea'],
    ['delete <NOMBRE>', 'Borra un secreto'],
    ['--env <entorno>', '`production` (por defecto) o `development`: son dos juegos de valores'],
    ['--token <token>', 'El token de despliegue. Por defecto, `OLIBIA_DEPLOY_TOKEN` o la sesión de `olibia login`'],
    ['--json', 'Escribe el resultado como JSON. Nunca incluye el valor']
  ],
  notes: [
    `El nombre va en mayúsculas, con números y guion bajo, y no empieza con \`${SECRET_LIMITS.reservedPrefix}\`. El valor mide hasta ${SECRET_LIMITS.valueBytes / 1024} KiB.`,
    'El valor nunca va como argumento. Llega por la entrada estándar (`olibia secrets set CLAVE_DEL_CORREO < clave.txt`) o se escribe cuando el comando lo pide.',
    'Un secreto llega a las funciones de servidor en `process.env`, desde la ejecución siguiente y sin publicar otra versión.',
    `Necesita la dirección de la API en \`${API_URL_ENV}\`. Sin ella, termina con ${EXIT.unavailable}.`,
    SERVICES.secrets.meanwhile
  ],
  run: async (context, { values, positionals }) => {
    const { output } = context;
    const [action] = positionals;
    const json = flag(values.json);
    const token = text(values.token);

    if (action === 'list') {
      const { client, app, name } = await remoteAppOf(context, token);
      const secrets = await listSecrets(client, app.id);
      if (json) {
        printJson(output, { ok: true, secrets });
        return EXIT.ok;
      }
      if (secrets.length === 0) {
        output.line(`  ${name} todavía no tiene secretos. El primero se define con \`olibia secrets set <NOMBRE>\`.`);
        return EXIT.ok;
      }
      const rows = [
        ['Nombre', 'Entorno', 'Cambió'],
        ...secrets.map(secret => [secret.name, ENVIRONMENT_LABEL[secret.environment] ?? secret.environment, secret.updated_at ?? ''])
      ];
      output.line();
      for (const row of table(rows)) output.line(row);
      output.line();
      return EXIT.ok;
    }

    if (action === 'set') {
      const secretName = secretNameOf('set', positionals);
      const environment = parseEnvironment(text(values.env));
      // Antes de pedir el valor se mira que haya dónde guardarlo.
      const { client, app } = await remoteAppOf(context, token);
      const value = await readSecretValue(context.stdin, output.ask, secretName);
      if (value === '') throw new CliError('empty_secret', 'El valor llegó vacío: no se guardó nada. Para quitar un secreto está `olibia secrets delete`.');
      if (Buffer.byteLength(value) > SECRET_LIMITS.valueBytes) {
        throw new CliError('secret_too_large', `El valor pasa de ${SECRET_LIMITS.valueBytes / 1024} KiB: no se guardó nada.`);
      }
      const saved = await setSecret(client, app.id, { name: secretName, value, environment });
      if (json) {
        printJson(output, { ok: true, secret: { name: saved.name ?? secretName, environment: saved.environment ?? environment, updated_at: saved.updated_at ?? null } });
        return EXIT.ok;
      }
      output.line(`  Secreto ${output.paint.bold(secretName)} guardado para ${ENVIRONMENT_LABEL[environment]}. Vale desde la próxima ejecución.`);
      return EXIT.ok;
    }

    if (action === 'delete') {
      const secretName = secretNameOf('delete', positionals);
      const { client, app, name } = await remoteAppOf(context, token);
      try {
        await deleteSecret(client, app.id, secretName);
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
          throw new CliError('secret_not_found', `${name} no tiene un secreto llamado ${secretName}. Los que hay salen con \`olibia secrets list\`.`);
        }
        throw error;
      }
      if (json) printJson(output, { ok: true, deleted: secretName });
      else output.line(`  Secreto ${output.paint.bold(secretName)} borrado.`);
      return EXIT.ok;
    }

    throw usageError('Falta qué hacer con los secretos: `olibia secrets list`, `olibia secrets set <NOMBRE>` u `olibia secrets delete <NOMBRE>`.');
  }
};

// ── logs ────────────────────────────────────────────────────────────────────

const logsCommand: Command = {
  name: 'logs',
  summary: 'Muestra los registros de la app',
  usage: 'olibia logs [--follow] [--level <nivel>] [--kind <clase>] [--since <fecha>] [--token <token>]',
  options: {
    follow: { type: 'boolean', short: 'f' },
    level: { type: 'string' },
    kind: { type: 'string' },
    since: { type: 'string' },
    token: { type: 'string' },
    ...JSON_OPTION
  },
  help: [
    ['-f, --follow', 'Sigue los registros en vivo'],
    ['--level <nivel>', 'debug, info, warn o error'],
    ['--kind <clase>', 'function, outbound, action, webhook, workflow_block o client'],
    ['--since <fecha>', 'Desde cuándo, en ISO 8601'],
    ['--token <token>', 'El token de despliegue. Por defecto, `OLIBIA_DEPLOY_TOKEN` o la sesión de `olibia login`'],
    ['--json', 'Una línea de JSON por registro']
  ],
  notes: [`Necesita la dirección de la API en \`${API_URL_ENV}\`. Sin ella, termina con ${EXIT.unavailable}.`, SERVICES.logs.meanwhile],
  run: async (context, { values }) => {
    const { output } = context;
    const target = resolveRemote(SERVICES.logs, { token: text(values.token), env: context.env });
    const client = createApiClient(target, context.fetchImpl);
    const project = await readyProject(context);
    const app = await findApp(client, project.slug);
    if (!app) throw new CliError('app_not_found', `${project.config.name} todavía no existe en Olibia: no hay registros que mostrar.`);
    const json = flag(values.json);
    const print = (log: RemoteLog): void => {
      if (json) return void output.raw(`${JSON.stringify(log)}\n`);
      const level = log.level === 'error' ? output.paint.red(log.level) : log.level === 'warn' ? output.paint.yellow(log.level) : output.paint.dim(log.level);
      const duration = typeof log.duration_ms === 'number' ? output.paint.dim(` · ${formatDuration(log.duration_ms)}`) : '';
      output.line(`  ${output.paint.dim(log.at)}  ${level.padEnd(5)}  ${log.kind} ${log.name}${duration}${log.message ? `  ${log.message}` : ''}`);
    };
    const query = { level: text(values.level), kind: text(values.kind), since: text(values.since) };
    if (flag(values.follow)) {
      await followLogs(client, app.id, query, print);
      return EXIT.ok;
    }
    const logs = await getLogs(client, app.id, query);
    if (logs.length === 0 && !json) output.line('  No hay registros para mostrar.');
    for (const log of logs) print(log);
    return EXIT.ok;
  }
};

// ── doctor ──────────────────────────────────────────────────────────────────

const doctorCommand: Command = {
  name: 'doctor',
  summary: 'Revisa el entorno y los errores más comunes',
  usage: 'olibia doctor [--json]',
  options: { ...JSON_OPTION },
  run: async (context, { values }) => {
    const report = await runDoctor(rootOf(context));
    const { output } = context;
    if (flag(values.json)) {
      printJson(output, report);
      return report.ok ? EXIT.ok : EXIT.failed;
    }
    const { green, yellow, red, dim } = output.paint;
    output.line();
    for (const check of report.checks) {
      const mark = check.status === 'ok' ? green('ok    ') : check.status === 'warning' ? yellow('aviso ') : red('error ');
      output.line(`  ${mark} ${check.title}`);
      if (check.detail) output.line(dim(`         ${check.detail}`));
    }
    output.line();
    const warnings = report.checks.filter(check => check.status === 'warning').length;
    output.line(
      report.ok
        ? `  ${green('Todo listo para trabajar')}${warnings > 0 ? `, con ${plural(warnings, 'aviso', 'avisos')}` : ''}.`
        : `  ${red('Hay algo que arreglar')} antes de seguir.`
    );
    output.line();
    return report.ok ? EXIT.ok : EXIT.failed;
  }
};

// ── mcp ─────────────────────────────────────────────────────────────────────

const mcpCommand: Command = {
  name: 'mcp',
  summary: 'Levanta el MCP Olibia: Creador de Apps para Claude Code o Cursor',
  usage: 'olibia mcp',
  notes: [
    'Habla por la entrada y la salida estándar: lo arranca tu editor, no hace falta correrlo a mano.',
    'Una app nueva ya lo trae registrado con el nombre `olibia-apps`: en `.mcp.json` para Claude Code y en `.cursor/mcp.json` para Cursor.'
  ],
  run: async context => {
    // Primero el que viaja al lado del comando; si no, el paquete del workspace.
    const server = await loadAppsMcp();
    if (!server) {
      // La salida estándar es del protocolo: los mensajes para la persona van por la de errores.
      context.output.error('El MCP Olibia: Creador de Apps todavía no está instalado en esta versión de `olibia`.');
      context.output.error('Mientras tanto, `olibia validate --json` y `olibia add` dan lo mismo que sus herramientas.');
      return EXIT.unavailable;
    }
    await server.startStdioServer({ cwd: rootOf(context), version: cliVersion() });
    return EXIT.ok;
  }
};

// ── ayuda y despacho ────────────────────────────────────────────────────────

const COMMANDS: readonly Command[] = [
  initCommand,
  addCommand,
  devCommand,
  validateCommand,
  buildCommand,
  doctorCommand,
  versionCommand,
  secretsCommand,
  logsCommand,
  loginCommand,
  logoutCommand,
  whoamiCommand,
  mcpCommand
];

const GROUPS: readonly (readonly [string, readonly string[]])[] = [
  ['Crear', ['init', 'add']],
  ['Desarrollar', ['dev', 'validate', 'build', 'doctor']],
  ['Publicar', ['version', 'secrets', 'logs', 'login', 'logout', 'whoami']],
  ['Para agentes', ['mcp']]
];

const printHelp = (output: Output): void => {
  const { bold, dim } = output.paint;
  output.line();
  output.line(`  ${bold('olibia')} ${dim(cliVersion())}  ·  Construye apps dentro de Olibia`);
  output.line();
  output.line(`  Uso: olibia <comando> [opciones]`);
  for (const [group, names] of GROUPS) {
    output.line();
    output.line(`  ${bold(group)}`);
    for (const name of names) {
      const command = COMMANDS.find(candidate => candidate.name === name);
      if (command) output.line(`    ${name.padEnd(10)} ${command.summary}`);
    }
  }
  output.line();
  output.line(`  ${bold('Opciones generales')}`);
  output.line('    -C, --cwd <carpeta>   La carpeta del proyecto. Por defecto, la actual');
  output.line('    -h, --help            Esta ayuda, o la de un comando: `olibia build --help`');
  output.line('    -v, --version         La versión de olibia');
  output.line();
};

const printCommandHelp = (output: Output, command: Command): void => {
  const { bold, dim } = output.paint;
  output.line();
  output.line(`  ${command.summary}.`);
  output.line();
  output.line(`  ${bold('Uso')}`);
  for (const line of command.usage.split('\n')) output.line(`    ${line.trim()}`);
  if (command.help && command.help.length > 0) {
    output.line();
    output.line(`  ${bold('Opciones')}`);
    for (const row of table(command.help.map(([name, description]) => [name, description]), '    ')) output.line(row);
  }
  if (command.notes && command.notes.length > 0) {
    output.line();
    for (const note of command.notes) output.line(dim(`  ${note}`));
  }
  output.line();
};

const OPTION_NAME = /'(-{1,2}[^' ]+)[^']*'/;

/** Los errores de `parseArgs` vienen en inglés: se dicen en español. */
const parseFailure = (error: unknown, command: Command): CliError => {
  const code = (error as { code?: unknown }).code;
  const message = error instanceof Error ? error.message : String(error);
  const option = OPTION_NAME.exec(message)?.[1];
  const hint = ` Las opciones están en \`olibia ${command.name} --help\`.`;
  if (code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION') return usageError(`\`${option ?? 'Esa opción'}\` no es una opción de \`olibia ${command.name}\`.${hint}`);
  if (code === 'ERR_PARSE_ARGS_INVALID_OPTION_VALUE') return usageError(`A \`${option ?? 'una opción'}\` le falta su valor, o no lleva uno.${hint}`);
  return usageError(`No se entendieron los argumentos de \`olibia ${command.name}\`.${hint}`);
};

/** Corre el comando `olibia`. Devuelve el código de salida. */
export const run = async (argv: readonly string[], options: RunOptions = {}): Promise<number> => {
  const env = options.env ?? process.env;
  const output = createOutput(options.stdout ?? process.stdout, options.stderr ?? process.stderr, env);
  const [first, ...rest] = argv;

  if (first === '--version' || first === '-v') {
    output.line(cliVersion());
    return EXIT.ok;
  }
  if (first === undefined || first === '--help' || first === '-h' || first === 'help') {
    const asked = first === 'help' ? rest[0] : undefined;
    const command = COMMANDS.find(candidate => candidate.name === asked);
    if (command) printCommandHelp(output, command);
    else printHelp(output);
    return EXIT.ok;
  }

  const command = COMMANDS.find(candidate => candidate.name === first);
  if (!command) {
    output.error(`  \`${first}\` no es un comando de olibia. La lista sale con \`olibia --help\`.`);
    return EXIT.usage;
  }

  try {
    let parsed: Parsed;
    try {
      parsed = parseArgs({
        args: [...rest],
        options: { ...COMMON_OPTIONS, ...command.options },
        allowPositionals: true,
        strict: true
      }) as Parsed;
    } catch (error) {
      throw parseFailure(error, command);
    }
    if (flag(parsed.values.help)) {
      printCommandHelp(output, command);
      return EXIT.ok;
    }
    const cwd = resolve(options.cwd ?? process.cwd(), text(parsed.values.cwd) ?? '.');
    return await command.run(
      { cwd, env, output, stdin: options.stdin ?? process.stdin, fetchImpl: options.fetch ?? fetch, signal: options.signal },
      parsed
    );
  } catch (error) {
    const json = rest.includes('--json');
    if (error instanceof CliError) {
      if (json) printJson(output, { ok: false, issues: [{ code: error.code, severity: 'error', file: null, line: null, message: error.message }] });
      else for (const line of error.message.split('\n')) output.error(`  ${line}`);
      return error.exitCode;
    }
    if (error instanceof ApiError) {
      const message = `Olibia respondió ${error.status}: ${error.message}`;
      if (json) printJson(output, { ok: false, issues: [{ code: error.code, severity: 'error', file: null, line: null, message }] });
      else output.error(`  ${message}`);
      return EXIT.failed;
    }
    const message = error instanceof Error ? (error.stack ?? error.message) : String(error);
    output.error('  Algo falló dentro de olibia. Si se repite, avísanos con este detalle:');
    output.error(message);
    return EXIT.failed;
  }
};

/** Los comandos que existen, en el orden de la ayuda. */
export const COMMAND_NAMES: readonly string[] = COMMANDS.map(command => command.name);
