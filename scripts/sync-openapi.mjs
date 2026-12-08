#!/usr/bin/env node
// Trae el contrato de la API de olibia-web a `openapi/` como una **copia
// pública**: el mismo contrato, sin lo que solo le sirve al equipo que lo
// escribe. De esa copia salen los datos del MCP Olibia: Creador de Apps
// (`corepack pnpm --filter @olibia-internal/apps-mcp gen:data`) y la
// referencia de la API del sitio de documentación (https://olibia.com/docs),
// que vive en olibia-web: allá se copia y se regenera.
//
// Qué quita al copiar:
//
// 1. Las claves `x-ticket` y `x-internal-notes`, en cualquier nivel.
// 2. Los comentarios del archivo, que hablan de cómo lo trabaja el equipo.
//    La copia lleva su propio encabezado.
// 3. Como red de seguridad, las frases de `description`, `summary` y `title`
//    que nombran un ticket, una épica, un documento interno o un equipo. Lo
//    normal es que no encuentre ninguna: si encuentra, lo dice.
//
// Uso:
//   node scripts/sync-openapi.mjs <ruta-a-olibia-web>
//   OLIBIA_WEB_DIR=<ruta-a-olibia-web> node scripts/sync-openapi.mjs
//   node scripts/sync-openapi.mjs            (usa ../olibia-web-app-studio)
//   node scripts/sync-openapi.mjs --report   (además lista cada frase que quitó)
//   node scripts/sync-openapi.mjs --check    (falla si la copia no se puede publicar o quedó vieja)
//
// `--check` revisa, sin escribir nada:
//
// - que la copia coincida con su huella;
// - que no nombre las claves internas ni traiga códigos de ticket en ninguna
//   parte, tampoco en un comentario;
// - y, si encuentra el repo de olibia-web, que sea la copia del contrato de
//   hoy. Sin ese repo a mano (en CI), se queda en los dos primeros.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FILE_NAME = 'olibia-v1.openapi.yaml';
const SOURCE_FILE = `docs/api/${FILE_NAME}`;
const DEFAULT_WEB_DIR = '../olibia-web-app-studio';
const TARGET_FILE = join(repoRoot, 'openapi', FILE_NAME);
/** La huella de la copia, con el formato de `shasum -a 256`: se puede revisar con `shasum -c`. */
const HASH_FILE = `${TARGET_FILE}.sha256`;
/** De qué contrato salió la copia y qué se le quitó. */
const SYNC_FILE = join(repoRoot, 'openapi', 'olibia-v1.openapi.sync.json');

/** Las claves que solo le sirven al equipo que escribe el contrato. */
const INTERNAL_KEYS = new Set(['x-ticket', 'x-internal-notes']);
/** Las claves cuyo texto lee una persona: ahí corre la red de seguridad. */
const TEXT_KEYS = new Set(['description', 'summary', 'title']);
/** El encabezado de la copia: reemplaza al del contrato de origen. */
const PUBLIC_HEADER = [
  ' API de Olibia - contrato OpenAPI 3.1',
  '',
  ' Copia pública del contrato. La escribe `scripts/sync-openapi.mjs`: no se edita a mano.',
  ' De ella salen la referencia de la API del sitio de documentación y los datos del MCP Olibia: Creador de Apps.'
].join('\n');
/** Una respuesta de OpenAPI exige `description`: si queda vacía, se conserva vacía. */
const KEEPS_EMPTY_UNDER = 'responses';

const fail = message => {
  process.stderr.write(`sync-openapi: ${message}\n`);
  process.exit(1);
};

const say = message => process.stdout.write(`sync-openapi: ${message}\n`);

/** La huella es el sha256 del texto tal cual, byte por byte. */
export const hashOf = content => createHash('sha256').update(content).digest('hex');

const hashLineOf = hash => `${hash}  ${FILE_NAME}\n`;

// El limpiador de textos es el mismo con el que el sitio de documentación
// arma la referencia: la copia y la referencia se limpian con las mismas
// reglas. El analizador de YAML es el del MCP.
const loadTools = async () => {
  let yaml;
  try {
    yaml = createRequire(join(repoRoot, 'packages', 'apps-mcp', 'package.json'))('yaml');
  } catch {
    fail('falta instalar las dependencias: corre `corepack pnpm install` en la raíz');
  }
  const sanitize = await import(new URL('./lib/contract-sanitize.mjs', import.meta.url).href);
  return { yaml, sanitize };
};

/**
 * La copia pública de un contrato.
 * Devuelve el texto y la cuenta de lo que se quitó.
 */
const publicCopyOf = (sourceText, { yaml, sanitize }) => {
  const document = yaml.parseDocument(sourceText);
  if (document.errors.length > 0) fail(`el contrato no es YAML válido: ${document.errors[0].message}`);

  const sanitizer = sanitize.createSanitizer();
  const removedKeys = Object.fromEntries([...INTERNAL_KEYS].map(key => [key, 0]));
  const keyOf = pair => (yaml.isScalar(pair.key) ? String(pair.key.value) : '');

  // Los comentarios son del equipo que escribe el contrato: no viajan.
  let removedComments = 0;
  const dropComments = node => {
    if (!node || typeof node !== 'object') return;
    for (const field of ['comment', 'commentBefore']) {
      if (typeof node[field] === 'string' && node[field] !== '') {
        removedComments += 1;
        node[field] = null;
      }
    }
  };
  dropComments(document);
  yaml.visit(document, {
    Node(_key, node) {
      dropComments(node);
    },
    Pair(_key, pair) {
      dropComments(pair.key);
    }
  });
  document.commentBefore = PUBLIC_HEADER;

  yaml.visit(document, {
    Pair(_key, pair, path) {
      const key = keyOf(pair);
      if (INTERNAL_KEYS.has(key)) {
        removedKeys[key] += 1;
        return yaml.visit.REMOVE;
      }
      if (!TEXT_KEYS.has(key) || !yaml.isScalar(pair.value) || typeof pair.value.value !== 'string') return undefined;

      const pairs = path.filter(node => yaml.isPair(node));
      const where = pairs.map(keyOf).concat(key).join('.');
      const cleaned = sanitizer.cleanMarkdown(pair.value.value, where);
      if (cleaned === pair.value.value) return undefined;
      if (cleaned.trim() === '') {
        const underResponses = pairs.slice(-2).some(node => keyOf(node) === KEEPS_EMPTY_UNDER);
        if (!underResponses) return yaml.visit.REMOVE;
        pair.value.value = '';
        // Un texto vacío no puede quedar como bloque (`|` o `>`).
        pair.value.type = 'QUOTE_SINGLE';
        return undefined;
      }
      pair.value.value = cleaned;
      // Un texto que quedó en una línea deja de ser un bloque.
      if (!cleaned.includes('\n') && (pair.value.type === 'BLOCK_FOLDED' || pair.value.type === 'BLOCK_LITERAL')) {
        pair.value.type = 'PLAIN';
      }
      return undefined;
    }
  });

  const sentences = {};
  for (const { reason } of sanitizer.dropped) sentences[reason] = (sentences[reason] ?? 0) + 1;
  return {
    text: document.toString({ lineWidth: 0 }),
    removed: { keys: removedKeys, comments: removedComments, sentences, total: sanitizer.dropped.length },
    dropped: sanitizer.dropped
  };
};

/** Lo que una copia pública no puede traer. Devuelve los problemas, con su línea. */
const publicProblemsOf = (copyText, { sanitize }) => {
  const problems = [];
  const keyPattern = new RegExp(`(?<![\\w-])(${[...INTERNAL_KEYS].join('|')})(?![\\w-])`, 'u');
  copyText.split('\n').forEach((line, index) => {
    const key = keyPattern.exec(line);
    if (key) problems.push(`línea ${index + 1}: nombra la clave interna \`${key[1]}\``);
    const ticket = sanitize.TICKET_CODE.exec(line);
    if (ticket) problems.push(`línea ${index + 1}: el código de ticket \`${ticket[0]}\``);
  });
  return problems;
};

const describeRemoved = removed => {
  const keys = Object.entries(removed.keys)
    .map(([key, count]) => `${count} \`${key}\``)
    .join(' y ');
  const reasons = Object.entries(removed.sentences)
    .map(([reason, count]) => `${count} por ${reason}`)
    .join(', ');
  const comments = `${removed.comments} ${removed.comments === 1 ? 'comentario' : 'comentarios'}`;
  return `quitó ${keys} y ${comments}; la red de seguridad quitó ${removed.total} ${removed.total === 1 ? 'frase' : 'frases'}${reasons ? ` (${reasons})` : ''}`;
};

const args = process.argv.slice(2);
const explicitWebDir = args.find(arg => !arg.startsWith('--')) ?? process.env.OLIBIA_WEB_DIR;
const webDir = resolve(repoRoot, explicitWebDir ?? DEFAULT_WEB_DIR);
const sourcePath = join(webDir, SOURCE_FILE);
const tools = await loadTools();

if (args.includes('--check')) {
  if (!existsSync(TARGET_FILE) || !existsSync(HASH_FILE)) fail('falta la copia del contrato o su huella: corre `node scripts/sync-openapi.mjs`');
  const copyText = readFileSync(TARGET_FILE, 'utf8');
  const copyHash = hashOf(copyText);
  const recordedHash = readFileSync(HASH_FILE, 'utf8').trim().split(/\s+/)[0];
  if (copyHash !== recordedHash) fail('la huella no coincide con la copia del contrato');

  const problems = publicProblemsOf(copyText, tools);
  if (problems.length > 0) {
    const shown = problems.slice(0, 20).map(problem => `  ${problem}`);
    const more = problems.length > shown.length ? [`  y ${problems.length - shown.length} más`] : [];
    fail(
      [
        `la copia no se puede publicar: trae ${problems.length} ${problems.length === 1 ? 'dato interno' : 'datos internos'}`,
        ...shown,
        ...more,
        'En el contrato, el ticket va en `x-ticket` y lo interno en `x-internal-notes`. Corrígelo allá y vuelve a correr `node scripts/sync-openapi.mjs`'
      ].join('\n')
    );
  }

  if (!existsSync(sourcePath)) {
    // Si alguien nombró el repo de olibia-web y no está, es un error. Si no, se avisa y se sigue.
    if (explicitWebDir) fail(`no existe ${sourcePath}`);
    say(`la copia se puede publicar y coincide con su huella (${copyHash.slice(0, 12)}); no se encontró olibia-web para comparar con el contrato de origen`);
    process.exit(0);
  }

  const expected = publicCopyOf(readFileSync(sourcePath, 'utf8'), tools);
  if (hashOf(expected.text) !== copyHash) {
    fail(
      'la copia quedó vieja: el contrato de olibia-web cambió. ' +
        'Corre `node scripts/sync-openapi.mjs` y después `corepack pnpm --filter @olibia-internal/apps-mcp gen:data`'
    );
  }
  say(`la copia está al día y se puede publicar (${copyHash.slice(0, 12)})`);
  process.exit(0);
}

if (!existsSync(sourcePath)) fail(`no existe ${sourcePath}: indica la ruta de olibia-web como argumento o en OLIBIA_WEB_DIR`);

const sourceText = readFileSync(sourcePath, 'utf8');
const copy = publicCopyOf(sourceText, tools);
const hash = hashOf(copy.text);
const previousHash = existsSync(HASH_FILE) ? readFileSync(HASH_FILE, 'utf8').trim().split(/\s+/)[0] : null;

mkdirSync(dirname(TARGET_FILE), { recursive: true });
writeFileSync(TARGET_FILE, copy.text);
writeFileSync(HASH_FILE, hashLineOf(hash));
// En el registro de la copia, las claves internas van sin su nombre: así
// `openapi/` no las nombra en ningún archivo.
const removedRecord = {
  ticketKeys: copy.removed.keys['x-ticket'],
  internalNoteKeys: copy.removed.keys['x-internal-notes'],
  comments: copy.removed.comments,
  sentences: copy.removed.sentences,
  sentencesTotal: copy.removed.total
};
writeFileSync(
  SYNC_FILE,
  `${JSON.stringify({ source: { sha256: hashOf(sourceText) }, copy: { file: FILE_NAME, sha256: hash }, removed: removedRecord }, null, 2)}\n`
);

say(`${previousHash === hash ? 'sin cambios' : 'copia pública escrita'}, huella ${hash.slice(0, 12)}`);
say(describeRemoved(copy.removed));

if (args.includes('--report') && copy.dropped.length > 0) {
  say('frases que quitó la red de seguridad:');
  for (const { where, reason, sentence } of copy.dropped) process.stdout.write(`  [${reason}] ${where}\n    ${sentence}\n`);
}

// Lo que la red de seguridad no alcanza (un código dentro de un ejemplo o de
// un bloque de código) se corrige en el contrato: acá solo se avisa.
const problems = publicProblemsOf(copy.text, tools);
if (problems.length > 0) {
  process.stderr.write(
    `sync-openapi: la copia todavía trae ${problems.length} ${problems.length === 1 ? 'dato interno' : 'datos internos'} y \`--check\` va a fallar:\n` +
      `${problems
        .slice(0, 20)
        .map(problem => `  ${problem}`)
        .join('\n')}\n`
  );
  process.exitCode = 1;
} else {
  say(
    'ahora corre `corepack pnpm --filter @olibia-internal/apps-mcp gen:data` y copia el contrato al sitio de documentación de olibia-web, que regenera su referencia de la API'
  );
}
