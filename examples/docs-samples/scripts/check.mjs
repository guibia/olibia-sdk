#!/usr/bin/env node
// Revisa que el código de la documentación sea de verdad.
//
// Uso (desde la raíz del repo, con el SDK compilado):
//   corepack pnpm --filter docs-samples check
//
// Qué revisa, en este orden:
//
// 1. Esta carpeta es una app de Olibia con las muestras que no salen ni de la
//    plantilla ni de la app de ejemplo. Pasa `olibia validate` sin errores ni
//    avisos: carpetas, tipos contra el SDK compilado y reglas de diseño.
//    `headless/` es la muestra de una app sin interfaz, un proyecto aparte:
//    se empaqueta y tiene que salir sin código del cliente.
// 2. La muestra del backend de quien programa (`backend/`) pasa los tipos de
//    Node.
// 3. La app de las muestras se empaqueta y se pinta en el mismo runtime que
//    corre dentro de Olibia: ningún componente rechaza sus propiedades.
// 4. Cada bloque de código de las páginas es un tramo exacto de un archivo
//    de la plantilla, de la app de ejemplo, de estas muestras o de la
//    referencia del SDK. Un bloque que nadie revisó no se publica.
// 5. Cada comando `olibia` de un bloque de terminal existe, con sus opciones.
//
// Las páginas viven en olibia-web (https://olibia.com/docs): los pasos 4 y 5
// las leen de allá (`scripts/lib/olibia-web-docs.mjs`). Sin ese repo al lado
// se revisan solo los pasos 1 a 3, y se avisa.

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findOlibiaWebDocs } from '../../../scripts/lib/olibia-web-docs.mjs';

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(appRoot, '..', '..');
const samplesRoot = appRoot;
const SAMPLES = relative(repoRoot, samplesRoot);
const docs = findOlibiaWebDocs(repoRoot);
const require = createRequire(join(appRoot, 'package.json'));
const sdkRoot = dirname(require.resolve('olibia/package.json'));
const olibiaBin = join(sdkRoot, 'bin', 'olibia.js');

const problems = [];
const say = message => process.stdout.write(`check-samples: ${message}\n`);
const problem = message => problems.push(message);

const olibia = (args, cwd = samplesRoot) => spawnSync(process.execPath, [olibiaBin, ...args], { cwd, encoding: 'utf8' });

// ── 1. Las muestras pasan `olibia validate` ─────────────────────────────────

const validation = olibia(['validate', '--json']);
let report = null;
try {
  report = JSON.parse(validation.stdout);
} catch {
  problem(`\`olibia validate\` no respondió JSON:\n${validation.stdout}${validation.stderr}`);
}
if (report) {
  for (const issue of report.issues) {
    problem(`${SAMPLES}/${issue.file ?? ''}${issue.line ? `:${issue.line}` : ''}: ${issue.message} (${issue.code})`);
  }
  if (report.issues.length === 0) say('las muestras pasan `olibia validate` sin errores ni avisos');
}

// La muestra de una app sin interfaz (`headless/`) es otro proyecto:
// solo su configuración. Tiene que validar y empaquetarse sin código.
const headlessRoot = join(samplesRoot, 'headless');
const headlessBuild = olibia(['build', '--json'], headlessRoot);
let headless = null;
try {
  headless = JSON.parse(headlessBuild.stdout);
} catch {
  problem(`\`olibia build\` de ${SAMPLES}/headless no respondió JSON:\n${headlessBuild.stdout}${headlessBuild.stderr}`);
}
if (headless) {
  for (const issue of headless.issues) problem(`${SAMPLES}/headless: ${issue.message} (${issue.code})`);
  const manifest = headless.manifest;
  const isHeadless = manifest?.appToken === true && manifest.bundle === null && manifest.extensions.length === 0 && manifest.pages.length === 0;
  if (headless.ok && isHeadless) say('la muestra sin interfaz se empaqueta sin código del cliente');
  else if (headless.issues.length === 0) problem(`${SAMPLES}/headless ya no es una app sin interfaz: declara \`appToken\` y ningún lugar`);
}

// ── 2. La muestra del backend pasa los tipos de Node ────────────────────────

const tsc = spawnSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', join(samplesRoot, 'backend', 'tsconfig.json')], {
  cwd: appRoot,
  encoding: 'utf8'
});
if (tsc.status === 0) say('la muestra del backend pasa los tipos');
else problem(`${SAMPLES}/backend no pasa los tipos:\n${tsc.stdout}${tsc.stderr}`);

// Las muestras de configuración (`agents/`) son JSON de verdad.
const agentsDir = join(samplesRoot, 'agents');
for (const name of existsSync(agentsDir) ? readdirSync(agentsDir) : []) {
  try {
    JSON.parse(readFileSync(join(agentsDir, name), 'utf8'));
  } catch (error) {
    problem(`${SAMPLES}/agents/${name} no es JSON válido: ${error.message}`);
  }
}

// ── 3. Las muestras se pintan en el runtime ─────────────────────────────────

const runtimeCheck = async () => {
  const build = olibia(['build', '--json']);
  let result = null;
  try {
    result = JSON.parse(build.stdout);
  } catch {
    return problem(`\`olibia build\` no respondió JSON:\n${build.stdout}${build.stderr}`);
  }
  if (!result.ok) return problem('las muestras no se pudieron empaquetar');

  const { unzipSync } = createRequire(join(sdkRoot, 'package.json'))('fflate');
  const files = unzipSync(readFileSync(result.package.path));
  const { createTestHost } = await import('olibia/testing');
  const deal = index => ({ id: `deal_${index}`, values: { name: `Negocio ${index}`, amount: 1_000_000 * index, stage_id: 'Negociación' } });
  const host = await createTestHost({
    bundle: new TextDecoder().decode(files['client.js']),
    handlers: {
      'data.get': () => ({ record: { id: 'rec_1', values: { name: 'Comercial Andina' } } }),
      'data.query': () => ({ rows: [deal(1), deal(2)], total: 2, page: 1, pageSize: 10 }),
      'data.aggregate': () => ({ points: [{ key: 'a', label: 'Negociación', value: 3_000_000 }], total: 3_000_000 })
    }
  });
  try {
    for (const error of host.errors) problem(`la app de las muestras no carga: ${JSON.stringify(error)}`);
    const record = { object: 'company', recordId: 'rec_1' };
    const roots = [
      ['la página', await host.openPage('resumen')],
      ['la pestaña', await host.openExtension('cobranza', { record })]
    ];
    for (const [name, root] of roots) {
      // Un hook de datos tarda en pintarse: se espera a que la carga se vaya.
      await root.waitFor(current => current.allByType('loading').every(node => node.props.label !== undefined)).catch(() => undefined);
      await host.settle();
      for (const error of root.errors) problem(`${name} de las muestras falla al pintarse: ${JSON.stringify(error)}`);
      for (const error of root.treeErrors) problem(`${name} de las muestras manda un árbol que el protocolo rechaza: ${JSON.stringify(error)}`);
      if (root.errors.length === 0 && root.treeErrors.length === 0) say(`${name} de las muestras se pinta en el runtime: ${root.nodes.length} nodos`);
    }
  } finally {
    await host.dispose();
  }
  return undefined;
};

if (problems.length === 0) await runtimeCheck();

// ── 4. Cada bloque de código sale de un archivo revisado ────────────────────

const SDK_VERSION = JSON.parse(readFileSync(join(sdkRoot, 'package.json'), 'utf8')).version;
/** La app que crea «Tu primera app»: con ella se llenan los huecos de la plantilla. */
const TEMPLATE_VALUES = { __APP_SLUG__: 'seguimiento', __APP_NAME__: 'Seguimiento', __OLIBIA_SDK_SPEC__: `^${SDK_VERSION}` };
const SKIP_DIRS = new Set(['node_modules', 'dist', '.turbo', '.next']);
const TEXT_FILES = new Set(['.ts', '.tsx', '.json', '.md', '.yml', '.yaml', '.mjs', '.js', '']);

const walk = dir =>
  readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    if (SKIP_DIRS.has(entry.name)) return [];
    const full = join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });

const sourceFiles = [
  ...walk(join(repoRoot, 'templates', 'default')),
  ...walk(join(repoRoot, 'examples', 'cobranza')),
  // Este script no es una muestra.
  ...walk(samplesRoot).filter(file => !file.startsWith(join(samplesRoot, 'scripts'))),
  join(sdkRoot, 'API.md'),
  join(repoRoot, 'packages', 'cli', 'DEV-SERVER.md')
].filter(file => TEXT_FILES.has(extname(file)) && existsSync(file));

const sources = sourceFiles.map(file => {
  let text = readFileSync(file, 'utf8');
  if (file.includes(`${join('templates', 'default')}`)) {
    for (const [hole, value] of Object.entries(TEMPLATE_VALUES)) text = text.replaceAll(hole, value);
  }
  const lines = text.split('\n').map(line => line.replace(/\s+$/u, ''));
  return { file: relative(repoRoot, file), lines, trimmed: lines.map(line => line.trim()) };
});

/** Quita la sangría común de un tramo. */
const dedent = lines => {
  const indents = lines.filter(line => line.trim() !== '').map(line => /^\s*/u.exec(line)[0].length);
  const cut = indents.length > 0 ? Math.min(...indents) : 0;
  return lines.map(line => line.slice(cut));
};

/** El archivo donde un bloque aparece tal cual, o `null`. */
const findSource = blockLines => {
  const wanted = dedent(blockLines);
  const first = wanted[0].trim();
  for (const source of sources) {
    for (let start = 0; start + wanted.length <= source.lines.length; start += 1) {
      if (source.trimmed[start] !== first) continue;
      const window = dedent(source.lines.slice(start, start + wanted.length));
      if (window.every((line, index) => line === wanted[index])) return source.file;
    }
  }
  return null;
};

const CHECKED_LANGUAGES = new Set(['ts', 'tsx', 'json', 'jsonc', 'yaml', 'yml']);
/** Las páginas con código del SDK. Las de la API traen ejemplos del contrato, que revisa `gen:api`. */
const isChecked = file => /^sdk\//u.test(file) || /^ai\/(?:apps-mcp|building-with-agents)\.mdx$/u.test(file) || file === 'release-notes.mdx';

const contentRoot = docs?.contentDir;
const mdxFiles = contentRoot
  ? walk(contentRoot)
      .filter(file => file.endsWith('.mdx'))
      .map(file => relative(contentRoot, file))
      .filter(isChecked)
  : [];

const blocksOf = file => {
  const lines = readFileSync(join(contentRoot, file), 'utf8').split('\n');
  const blocks = [];
  let open = null;
  lines.forEach((line, index) => {
    const fence = /^(\s*)```(\S*)/u.exec(line);
    if (!fence) return void open?.lines.push(line.replace(/\s+$/u, ''));
    if (open) {
      blocks.push(open);
      open = null;
    } else {
      open = { file, line: index + 1, lang: fence[2], lines: [] };
    }
  });
  return blocks;
};

let checkedBlocks = 0;
const terminalBlocks = [];
for (const file of mdxFiles) {
  for (const block of blocksOf(file)) {
    if (block.lang === 'bash') terminalBlocks.push(block);
    if (!CHECKED_LANGUAGES.has(block.lang)) continue;
    while (block.lines.length > 0 && block.lines[0].trim() === '') block.lines.shift();
    while (block.lines.length > 0 && block.lines.at(-1).trim() === '') block.lines.pop();
    if (block.lines.length === 0) continue;
    checkedBlocks += 1;
    if (!findSource(block.lines)) {
      problem(
        `content/docs/${block.file}:${block.line}: este bloque de \`${block.lang}\` no sale de la plantilla, de la app de ejemplo, de ${SAMPLES}/ ni de la referencia del SDK. ` +
          `Empieza con: ${block.lines[0].trim().slice(0, 80)}`
      );
    }
  }
}
if (docs) say(`${checkedBlocks} bloques de código de ${mdxFiles.length} páginas salen de un archivo revisado`);
else say('aviso: no se encontraron las páginas de olibia-web (`OLIBIA_WEB_DIR` o `../olibia-web`): no se revisan sus bloques de código ni sus comandos');

// ── 5. Cada comando `olibia` existe, con sus opciones ───────────────────────

const helpOf = args => {
  try {
    return execFileSync(process.execPath, [olibiaBin, ...args, '--help'], { encoding: 'utf8' });
  } catch (error) {
    return typeof error.stdout === 'string' ? error.stdout : '';
  }
};
const flagsIn = text => new Set(text.match(/(?<![\w-])--?[a-zA-Z][\w-]*/gu) ?? []);
const generalHelp = helpOf([]);
const commands = new Map();
for (const match of generalHelp.matchAll(/^\s{2,}([a-z]+)\s{2,}\S/gmu)) {
  const help = helpOf([match[1]]);
  if (help.includes(`olibia ${match[1]}`)) commands.set(match[1], new Set([...flagsIn(help), ...flagsIn(generalHelp)]));
}

let checkedCommands = 0;
for (const block of terminalBlocks) {
  block.lines.forEach((line, offset) => {
    const call = /(?:^|\s)olibia\s+([^#]*)/u.exec(line.replace(/\\$/u, ''));
    if (!call) return;
    const [command, ...rest] = call[1].trim().split(/\s+/u);
    if (command === '' || command.startsWith('-')) return;
    checkedCommands += 1;
    const where = `content/docs/${block.file}:${block.line + offset + 1}`;
    const flags = commands.get(command);
    if (!flags) return void problem(`${where}: \`olibia ${command}\` no es un comando`);
    for (const token of rest) {
      const flag = /^--?[a-zA-Z][\w-]*/u.exec(token)?.[0];
      if (flag && !flags.has(flag)) problem(`${where}: \`olibia ${command}\` no tiene la opción \`${flag}\``);
    }
  });
}
if (docs) say(`${checkedCommands} comandos \`olibia\` de los bloques de terminal existen con sus opciones (${commands.size} comandos en la ayuda)`);

if (problems.length > 0) {
  for (const message of problems) process.stderr.write(`check-samples: ${message}\n`);
  process.stderr.write(`check-samples: ${problems.length} ${problems.length === 1 ? 'problema' : 'problemas'}\n`);
  process.exit(1);
}
say('todo en orden');
