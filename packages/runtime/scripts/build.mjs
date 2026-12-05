#!/usr/bin/env node
// Compila el runtime de dos maneras:
//
//   dist/lib/                  los módulos y sus tipos (tsc). Los toma el
//                              paquete `olibia` para sus tipos y para
//                              `olibia/testing`.
//   dist/runtime.v<mayor>.<huella>.js
//                              el archivo que corre dentro del Worker: un solo
//                              IIFE con React, el reconciliador, el
//                              planificador y el cliente del SDK.
//   dist/runtime-manifest.json qué archivo es, su huella y sus versiones.
//                              Lo lee el script de olibia-web que copia el
//                              runtime a `public/app-sdk/`.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(packageRoot, 'dist');
const require = createRequire(import.meta.url);

const fail = message => {
  process.stderr.write(`runtime build: ${message}\n`);
  process.exit(1);
};

// ── 1. Los módulos y sus tipos ──────────────────────────────────────────────

rmSync(join(dist, 'lib'), { recursive: true, force: true });
execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', 'tsconfig.build.json'], {
  cwd: packageRoot,
  stdio: 'inherit'
});

// ── 2. Las versiones, leídas del código ─────────────────────────────────────

const constants = await build({
  stdin: {
    contents: [
      "export { PROTOCOL_VERSION, RUNTIME_MAJOR } from '@olibia-internal/protocol';",
      "export { RUNTIME_VERSION } from './src/version';",
      "export { CATALOG_HASH } from './src/client/catalog.generated';"
    ].join('\n'),
    resolveDir: packageRoot,
    loader: 'ts'
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
  logLevel: 'warning'
});
const constantsSource = constants.outputFiles[0]?.text ?? '';
const { PROTOCOL_VERSION, RUNTIME_MAJOR, RUNTIME_VERSION, CATALOG_HASH } = await import(
  `data:text/javascript;base64,${Buffer.from(constantsSource).toString('base64')}`
);

const versionOf = name => JSON.parse(readFileSync(require.resolve(`${name}/package.json`), 'utf8')).version;

if (Number(RUNTIME_VERSION.split('.')[0]) !== RUNTIME_MAJOR) {
  fail(`la versión del runtime (${RUNTIME_VERSION}) no coincide con el mayor del protocolo (${RUNTIME_MAJOR})`);
}

// ── 3. El archivo del Worker ────────────────────────────────────────────────

const bundle = await build({
  entryPoints: [join(packageRoot, 'src/worker.ts')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2020',
  minify: true,
  // El runtime siempre lleva el React de producción: es un solo archivo por mayor.
  define: { 'process.env.NODE_ENV': '"production"' },
  write: false,
  metafile: true,
  logLevel: 'warning'
});

// Lo que no puede entrar: el esquema del manifiesto (zod) es del CLI y del
// anfitrión, y `react-dom` no tiene nada que hacer en un Worker.
const included = Object.values(bundle.metafile.outputs).flatMap(output =>
  Object.entries(output.inputs)
    .filter(([, input]) => input.bytesInOutput > 0)
    .map(([path]) => path)
);
for (const banned of ['/zod/', '/react-dom/']) {
  const found = included.find(path => path.includes(banned));
  if (found) fail(`el archivo del runtime no puede incluir ${banned.replaceAll('/', '')} (${found})`);
}

const output = bundle.outputFiles[0];
if (!output) fail('esbuild no devolvió el archivo del runtime');

const sha256 = createHash('sha256').update(output.contents).digest('hex');
const file = `runtime.v${RUNTIME_MAJOR}.${sha256.slice(0, 10)}.js`;

mkdirSync(dist, { recursive: true });
for (const entry of readdirSync(dist)) {
  if (/^runtime\.v\d+\.[a-f0-9]+\.js$/.test(entry)) rmSync(join(dist, entry));
}
writeFileSync(join(dist, file), output.contents);

const manifest = {
  file,
  sha256,
  bytes: output.contents.byteLength,
  protocol: PROTOCOL_VERSION,
  runtime: RUNTIME_VERSION,
  major: RUNTIME_MAJOR,
  react: versionOf('react'),
  reconciler: versionOf('react-reconciler'),
  scheduler: versionOf('scheduler'),
  catalog: CATALOG_HASH,
  global: '__OLIBIA_SDK__'
};
writeFileSync(join(dist, 'runtime-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

process.stdout.write(`runtime build: ${file} (${(manifest.bytes / 1024).toFixed(1)} KiB)\n`);
