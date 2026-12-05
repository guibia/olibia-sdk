#!/usr/bin/env node
// Compila el paquete `olibia`.
//
//   dist/*.js      las cuatro entradas (`olibia`, `/client`, `/server`,
//                  `/testing`), con lo que toman del runtime y del protocolo
//                  ya adentro. `react`, `react-reconciler` y `scheduler`
//                  quedan como dependencias.
//   dist/*.d.ts    sus tipos, en archivos que no nombran paquetes internos.
//   dist/cli/      el comando `olibia`: el CLI de `packages/cli` si ya está
//                  compilado, o un marcador mientras tanto. Adentro, en
//                  `apps-mcp/`, el servidor de `olibia mcp`.

import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { rollup } from 'rollup';
import { dts } from 'rollup-plugin-dts';

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(packageRoot, 'dist');
const types = join(packageRoot, '.types');
const require = createRequire(import.meta.url);
const manifest = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8'));

const ENTRIES = ['index', 'client', 'server', 'testing'];

/** Lo que el paquete publicado toma de quien lo instala. Todo lo demás va adentro. */
const EXTERNAL = ['react', 'react/jsx-runtime', 'react-reconciler', 'react-reconciler/constants.js', 'scheduler'];

const fail = message => {
  process.stderr.write(`olibia build: ${message}\n`);
  process.exit(1);
};

const filesUnder = directory =>
  readdirSync(directory).flatMap(name => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });

/**
 * `Register` se completa desde el proyecto de una app con
 * `declare module 'olibia'`. TypeScript solo lo permite si `olibia` lo
 * reexporta con asterisco desde un archivo: por eso no se junta con el resto.
 */
const registerSource = realpathSync(require.resolve('@olibia-internal/runtime/register')).replace(/\.js$/, '.d.ts');
const registerTarget = join(dist, 'register.js');

rmSync(dist, { recursive: true, force: true });
rmSync(types, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

// ── 1. Los tipos ────────────────────────────────────────────────────────────
//
// `tsc` escribe una declaración por archivo y después se juntan: los tipos
// del runtime y del protocolo quedan adentro, porque esos paquetes no se
// publican.

execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', 'tsconfig.build.json'], {
  cwd: packageRoot,
  stdio: 'inherit'
});

/**
 * Los paquetes internos están enlazados en `node_modules`: un mismo archivo
 * se alcanza por más de una ruta. Sin esto, sus tipos saldrían repetidos.
 */
const realPaths = {
  name: 'real-paths',
  async resolveId(source, importer, options) {
    const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
    if (!resolved || resolved.external) return resolved;
    const id = realpathSync(resolved.id);
    // `Register` queda en su propio archivo (ver más abajo).
    if (id === registerSource) return { id: registerTarget, external: true };
    return { ...resolved, id };
  }
};

const typesBundle = await rollup({
  input: Object.fromEntries(ENTRIES.map(entry => [entry, join(types, `${entry}.d.ts`)])),
  external: id => id === 'react' || id.startsWith('react/'),
  // El `tsconfig` hace que las rutas de los paquetes internos se resuelvan por sus `exports`.
  plugins: [realPaths, dts({ respectExternal: true, tsconfig: join(packageRoot, 'tsconfig.json') })],
  makeAbsoluteExternalsRelative: true,
  onwarn: warning => {
    // Una importación de tipos que no se usa en la salida no es un problema.
    if (warning.code === 'UNUSED_EXTERNAL_IMPORT' || warning.code === 'EMPTY_BUNDLE') return;
    process.stderr.write(`olibia build: ${warning.message}\n`);
  }
});
await typesBundle.write({
  dir: dist,
  format: 'es',
  entryFileNames: '[name].d.ts',
  chunkFileNames: 'types/[name]-[hash].d.ts'
});
await typesBundle.close();
rmSync(types, { recursive: true, force: true });

writeFileSync(
  join(dist, 'register.d.ts'),
  readFileSync(registerSource, 'utf8').replace(/\n\/\/# sourceMappingURL=.*\n?$/, '\n')
);
writeFileSync(registerTarget, 'export {};\n');

// Rollup escribe la ruta a ese archivo pasando por la carpeta de salida
// (`../dist/register.js`): se deja relativa a cada archivo.
for (const file of filesUnder(dist).filter(path => path.endsWith('.d.ts'))) {
  const text = readFileSync(file, 'utf8');
  const relative = dirname(file) === dist ? './register.js' : '../register.js';
  const fixed = text.replace(/(['"])(?:\.\.\/)+dist\/register\.js\1/g, `$1${relative}$1`);
  if (fixed !== text) writeFileSync(file, fixed);
}

// ── 2. El código ────────────────────────────────────────────────────────────

await build({
  entryPoints: Object.fromEntries(ENTRIES.map(entry => [entry, join(packageRoot, `src/${entry}.ts`)])),
  outdir: dist,
  bundle: true,
  // Lo que comparten las entradas va en un archivo aparte: así un error que
  // lanza `olibia/client` es de la misma clase que el que exporta `olibia`.
  splitting: true,
  chunkNames: 'chunks/[name]-[hash]',
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  mainFields: ['module', 'main'],
  external: EXTERNAL,
  define: { __OLIBIA_SDK_VERSION__: JSON.stringify(manifest.version) },
  logLevel: 'warning'
});

// ── 3. El comando ───────────────────────────────────────────────────────────

const cliDir = join(dist, 'cli');
let cliBundle = null;
try {
  cliBundle = require.resolve('@olibia-internal/cli/bundle');
} catch {
  cliBundle = null;
}
if (cliBundle && existsSync(cliBundle)) {
  cpSync(dirname(cliBundle), cliDir, { recursive: true });
  if (!existsSync(join(cliDir, 'cli.js'))) fail('el CLI compilado no trae `cli.js`');
  process.stdout.write('olibia build: dist/cli/ con el CLI de packages/cli\n');
} else {
  await build({
    entryPoints: { cli: join(packageRoot, 'src/cli.ts') },
    outdir: cliDir,
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node20',
    define: { __OLIBIA_SDK_VERSION__: JSON.stringify(manifest.version) },
    logLevel: 'warning'
  });
  process.stdout.write(
    'olibia build: AVISO: el CLI de packages/cli todavía no está compilado. dist/cli/ lleva un marcador: así no se publica.\n'
  );
}

// ── 4. El MCP Olibia: Creador de Apps ───────────────────────────────────────
//
// `olibia mcp` tiene que funcionar con solo instalar este paquete. El servidor
// (con sus datos adentro) viaja al lado del comando, en `dist/cli/apps-mcp/`,
// igual que el CLI: se copia la carpeta donde vive la exportación `./bundle`
// de `@olibia-internal/apps-mcp`.
//
// El comando lo busca ahí primero, al lado de su propio archivo
// (`packages/cli/src/mcp.ts`): acá no hace falta tocar su código.

const APPS_MCP_FILE = './apps-mcp/server.js';

let mcpBundle = null;
try {
  mcpBundle = require.resolve('@olibia-internal/apps-mcp/bundle');
} catch {
  mcpBundle = null;
}
if (cliBundle && existsSync(cliBundle) && mcpBundle && existsSync(mcpBundle)) {
  const mcpDir = join(cliDir, 'apps-mcp');
  cpSync(dirname(mcpBundle), mcpDir, { recursive: true });
  if (!existsSync(join(cliDir, APPS_MCP_FILE))) fail('el MCP Olibia: Creador de Apps compilado no trae `server.js`');

  // Lo que el servidor deja afuera de su archivo tiene que venir con este paquete.
  const declared = new Set([...Object.keys(manifest.dependencies ?? {}), ...Object.keys(manifest.peerDependencies ?? {})]);
  for (const file of filesUnder(mcpDir).filter(path => path.endsWith('.js'))) {
    for (const match of readFileSync(file, 'utf8').matchAll(/^import\s[^'"]*["']([^"']+)["'];?$/gm)) {
      const specifier = match[1];
      if (specifier.startsWith('node:') || specifier.startsWith('.')) continue;
      const [scopeOrName = '', name = ''] = specifier.split('/');
      const packageName = scopeOrName.startsWith('@') ? `${scopeOrName}/${name}` : scopeOrName;
      if (!declared.has(packageName)) {
        fail(`el MCP Olibia: Creador de Apps importa \`${packageName}\` y este paquete no lo declara: agrégalo a \`dependencies\``);
      }
    }
  }
  process.stdout.write('olibia build: dist/cli/apps-mcp/ con el MCP Olibia: Creador de Apps de packages/apps-mcp\n');
} else {
  process.stdout.write(
    'olibia build: AVISO: el MCP Olibia: Creador de Apps de packages/apps-mcp todavía no está compilado. `olibia mcp` va a decir que no está instalado: así no se publica.\n'
  );
}

// ── 5. Lo que no puede salir ────────────────────────────────────────────────

const LEAKS = ['@olibia-internal/', "from 'zod'", 'from "zod"'];
for (const file of filesUnder(dist)) {
  if (file.startsWith(cliDir)) continue;
  const text = readFileSync(file, 'utf8');
  const leak = LEAKS.find(marker => text.includes(marker));
  if (leak) fail(`${file.slice(packageRoot.length + 1)} nombra algo que no se publica: ${leak}`);
}

process.stdout.write(`olibia build: ${manifest.name}@${manifest.version} en dist/\n`);
