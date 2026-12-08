#!/usr/bin/env node
// Genera los datos con los que el MCP Olibia: Creador de Apps responde sin
// red: las páginas de la documentación, el catálogo de componentes, el índice
// de la API, la lista de acciones y las muestras de cada lugar. Quedan en
// `src/data/generated/`, como módulos de TypeScript, y viajan dentro del
// servidor.
//
// De dónde sale cada cosa:
//
//   docs.ts        las páginas de https://olibia.com/docs, pasadas a Markdown.
//                  Viven en olibia-web (`scripts/lib/olibia-web-docs.mjs` lo
//                  busca en `OLIBIA_WEB_DIR` o en `../olibia-web`). Sin ese
//                  repo, las páginas quedan como están en `docs.ts`
//   api.ts         openapi/olibia-v1.openapi.yaml
//   catalog.ts     packages/sdk/components.json y los tipos generados del runtime
//   extensions.ts  el generador de `olibia add` y examples/cobranza
//   actions.ts     la página `api/actions` de la documentación
//   meta.ts        con qué se generó todo lo anterior
//
// Uso (desde este paquete):
//   node scripts/gen-data.mjs            escribe los módulos
//   node scripts/gen-data.mjs --check    no escribe: falla si están viejos
//   node scripts/gen-data.mjs --report   además lista las frases internas que quitó del contrato
//
// Necesita el CLI compilado (`corepack pnpm --filter @olibia-internal/cli build`):
// de ahí salen los tipos de lugar y lo que crea `olibia add`.
//
// Para traer las páginas de la documentación:
//   OLIBIA_WEB_DIR=<ruta-a-olibia-web> node scripts/gen-data.mjs

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { buildActions } from './gen/actions.mjs';
import { buildApi } from './gen/api.mjs';
import { buildCatalog } from './gen/catalog.mjs';
import { buildDocs } from './gen/docs.mjs';
import { buildExtensions } from './gen/extensions.mjs';
import { findForbidden } from './gen/sanitize.mjs';
import { findOlibiaWebDocs } from '../../../scripts/lib/olibia-web-docs.mjs';

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(packageRoot, '../..');
const outDir = join(packageRoot, 'src', 'data', 'generated');

const SOURCES = {
  contract: join(repoRoot, 'openapi', 'olibia-v1.openapi.yaml'),
  components: join(repoRoot, 'packages', 'sdk', 'components.json'),
  componentTypes: join(repoRoot, 'packages', 'runtime', 'src', 'client', 'components.generated.ts'),
  forms: join(repoRoot, 'packages', 'runtime', 'src', 'client', 'forms.ts'),
  example: join(repoRoot, 'examples', 'cobranza'),
  sdkPackage: join(repoRoot, 'packages', 'sdk', 'package.json')
};

const args = new Set(process.argv.slice(2));
const say = message => process.stdout.write(`gen-data: ${message}\n`);
const warn = message => process.stderr.write(`gen-data: aviso: ${message}\n`);
const fail = message => {
  process.stderr.write(`gen-data: ${message}\n`);
  process.exit(1);
};

for (const [name, path] of Object.entries(SOURCES)) {
  if (!existsSync(path)) fail(`falta ${relative(repoRoot, path)} (${name})`);
}

let cli;
try {
  cli = await import('@olibia-internal/cli/bundle');
} catch (error) {
  fail(
    `no se pudo cargar el CLI compilado: corre \`corepack pnpm --filter @olibia-internal/cli build\` antes.\n${error instanceof Error ? error.message : String(error)}`
  );
}

// ── Las páginas ya generadas ────────────────────────────────────────────────

/**
 * Las páginas que ya tiene `docs.ts`, para cuando el repo de olibia-web no
 * está a mano. Cada elemento de la lista es un JSON dentro de comillas.
 */
const readGeneratedPages = file => {
  if (!existsSync(file)) fail(`falta ${relative(repoRoot, file)} y no se encontró olibia-web para generarlo: indica su ruta en OLIBIA_WEB_DIR`);
  const text = readFileSync(file, 'utf8');
  const list = text.slice(text.indexOf('export const DOC_PAGES'));
  return [...list.matchAll(/^ {2}("(?:[^"\\]|\\.)*"),?$/gmu)].map(match => JSON.parse(JSON.parse(match[1])));
};

// ── Los datos ───────────────────────────────────────────────────────────────

const contractText = readFileSync(SOURCES.contract, 'utf8');
const api = buildApi(YAML.parse(contractText));
const webDocs = findOlibiaWebDocs(repoRoot);
if (!webDocs) say('aviso: no se encontró olibia-web (`OLIBIA_WEB_DIR` o `../olibia-web`): las páginas de la documentación quedan como están en docs.ts');
const docs = webDocs ? await buildDocs({ ...webDocs, api: api.data }) : { pages: readGeneratedPages(join(outDir, 'docs.ts')), warnings: [] };
const catalog = buildCatalog({ componentsFile: SOURCES.components, typesFile: SOURCES.componentTypes, formsFile: SOURCES.forms });
const extensions = buildExtensions({ exampleDir: SOURCES.example, cli });
const actions = buildActions({ pages: docs.pages });

for (const warning of [...api.warnings, ...docs.warnings, ...actions.warnings]) warn(warning);

const sha256 = text => createHash('sha256').update(text).digest('hex');

const meta = {
  sdkVersion: JSON.parse(readFileSync(SOURCES.sdkPackage, 'utf8')).version,
  sources: {
    contract: { file: 'openapi/olibia-v1.openapi.yaml', sha256: sha256(contractText) },
    catalog: { file: 'packages/sdk/components.json', sha256: catalog.hash }
  },
  counts: {
    pages: docs.pages.length,
    pendingPages: docs.pages.filter(page => page.pending).length,
    components: catalog.components.length,
    operations: api.data.operations.length,
    schemas: Object.keys(api.data.schemas).length,
    actions: actions.actions.length,
    places: extensions.kinds.length
  }
};

// ── Los módulos ─────────────────────────────────────────────────────────────

/** El texto de un valor como un literal de TypeScript: un JSON dentro de comillas. Sin guiones largos. */
const literal = value => JSON.stringify(JSON.stringify(value).replace(/[\u2014\u2013]/gu, '-'));

const one = (name, about, value) => `/** ${about} Es un JSON: se lee con \`JSON.parse\`. */\nexport const ${name}: string = ${literal(value)};\n`;

const many = (name, about, values) =>
  `/** ${about} Un JSON por elemento: así un cambio en uno se ve en su línea. */\nexport const ${name}: readonly string[] = [\n${values
    .map(value => `  ${literal(value)}`)
    .join(',\n')}\n];\n`;

const header = source => `// Generado por scripts/gen-data.mjs a partir de ${source}. No se edita a mano.\n// Para regenerarlo: corepack pnpm --filter @olibia-internal/apps-mcp gen:data\n`;

const { operations, schemas, ...apiIndex } = api.data;
const { components, ...catalogIndex } = catalog;
const { kinds, ...extensionFacts } = extensions;

const outputs = new Map([
  ['docs.ts', [header('las páginas de https://olibia.com/docs (olibia-web)'), many('DOC_PAGES', 'Las páginas de la documentación, en el orden del menú.', docs.pages)].join('\n')],
  [
    'api.ts',
    [
      header('openapi/olibia-v1.openapi.yaml'),
      one('API_INDEX', 'Los datos generales del contrato: servidor, etiquetas, alcances y tipos de evento.', apiIndex),
      many('API_OPERATIONS', 'Las operaciones de la API, en el orden del contrato.', operations),
      many('API_SCHEMAS', 'Los esquemas con nombre del contrato, como pares `[nombre, esquema]`.', Object.entries(schemas))
    ].join('\n')
  ],
  [
    'catalog.ts',
    [
      header('packages/sdk/components.json y packages/runtime/src/client/components.generated.ts'),
      one('CATALOG_INDEX', 'Lo que vale para todo el catálogo: reglas de diseño, íconos, formatos, operadores y controles de formulario.', catalogIndex),
      many('CATALOG_COMPONENTS', 'Los componentes del catálogo, con sus propiedades.', components)
    ].join('\n')
  ],
  [
    'extensions.ts',
    [
      header('el generador de `olibia add` y examples/cobranza'),
      one('EXTENSION_FACTS', 'Lo que vale para todos los lugares.', extensionFacts),
      many('EXTENSION_KINDS', 'Cada lugar con sus dos muestras: lo que crea `olibia add` y el de la app de ejemplo.', kinds)
    ].join('\n')
  ],
  ['actions.ts', [header('la página `api/actions` de la documentación'), many('ACTIONS', 'Las acciones de Olibia que la documentación publica.', actions.actions)].join('\n')],
  ['meta.ts', [header('todas las fuentes'), one('DATA_META', 'Con qué se generaron los datos.', meta)].join('\n')]
]);

// Nada interno puede quedar en lo que lee un agente.
const leaks = [...outputs].flatMap(([file, content]) => findForbidden(content, file));
if (leaks.length > 0) fail(`los datos traen algo que no se publica:\n  ${leaks.join('\n  ')}`);

const current = file => (existsSync(join(outDir, file)) ? readFileSync(join(outDir, file), 'utf8') : null);
const changed = [...outputs].filter(([file, content]) => current(file) !== content).map(([file]) => file);
const stale = existsSync(outDir) ? readdirSync(outDir).filter(file => !outputs.has(file)) : [];

const bytes = [...outputs.values()].reduce((sum, content) => sum + Buffer.byteLength(content), 0);
const droppedByReason = api.dropped.reduce((counts, item) => ({ ...counts, [item.reason]: (counts[item.reason] ?? 0) + 1 }), {});
const summary =
  `${meta.counts.pages} páginas (${meta.counts.pendingPages} en preparación), ${meta.counts.components} componentes, ` +
  `${meta.counts.operations} operaciones, ${meta.counts.schemas} esquemas, ${meta.counts.actions} acciones y ${meta.counts.places} lugares; ` +
  `${(bytes / 1024).toFixed(0)} KB; ${api.dropped.length} frases internas quitadas del contrato` +
  (api.dropped.length > 0
    ? ` (${Object.entries(droppedByReason)
        .map(([reason, count]) => `${reason}: ${count}`)
        .join(', ')})`
    : '');

if (args.has('--report')) {
  for (const item of api.dropped) process.stdout.write(`[${item.reason}] ${item.where}: ${item.sentence}\n`);
}

if (args.has('--check')) {
  if (changed.length > 0 || stale.length > 0) {
    for (const file of changed) process.stderr.write(`gen-data: desactualizado: src/data/generated/${file}\n`);
    for (const file of stale) process.stderr.write(`gen-data: sobra: src/data/generated/${file}\n`);
    fail('los datos generados no coinciden con sus fuentes: corre `corepack pnpm --filter @olibia-internal/apps-mcp gen:data`');
  }
  say(`al día. ${summary}`);
  process.exit(0);
}

mkdirSync(outDir, { recursive: true });
for (const file of stale) rmSync(join(outDir, file));
for (const [file, content] of outputs) {
  if (current(file) !== content) writeFileSync(join(outDir, file), content);
}
say(summary);
say(`${changed.length} archivos escritos, ${stale.length} borrados, ${outputs.size} en total`);
