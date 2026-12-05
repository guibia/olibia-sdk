#!/usr/bin/env node
// Copia el manifiesto de componentes de olibia-web a `catalog/` y escribe su
// huella. El catálogo de las apps nativas es la única fuente de los
// componentes: el SDK genera sus tipos de esta copia.
//
// Uso:
//   node scripts/sync-catalog.mjs <ruta-a-olibia-web>
//   OLIBIA_WEB_DIR=<ruta-a-olibia-web> node scripts/sync-catalog.mjs
//   node scripts/sync-catalog.mjs --check   (solo revisa que la huella coincida)

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_FILE = 'docs/app-studio/native-app-manifest.json';
const TARGET_FILE = join(repoRoot, 'catalog', 'native-app-manifest.json');
const HASH_FILE = join(repoRoot, 'catalog', 'catalog-hash.json');

/** La huella sale del contenido normalizado: no cambia por el formato del archivo. */
export const hashOf = text =>
  createHash('sha256')
    .update(JSON.stringify(JSON.parse(text)))
    .digest('hex');

const hashRecordOf = text => {
  const manifest = JSON.parse(text);
  return {
    file: 'native-app-manifest.json',
    source: SOURCE_FILE,
    schemaVersion: manifest.schemaVersion,
    components: manifest.components.length,
    sha256: hashOf(text)
  };
};

const fail = message => {
  process.stderr.write(`sync-catalog: ${message}\n`);
  process.exit(1);
};

const args = process.argv.slice(2);

if (args.includes('--check')) {
  if (!existsSync(TARGET_FILE) || !existsSync(HASH_FILE)) fail('falta la copia del catálogo o su huella');
  const expected = hashRecordOf(readFileSync(TARGET_FILE, 'utf8'));
  const current = JSON.parse(readFileSync(HASH_FILE, 'utf8'));
  if (current.sha256 !== expected.sha256) fail('la huella no coincide con la copia del catálogo');
  process.stdout.write(`sync-catalog: la huella coincide (${expected.sha256.slice(0, 12)})\n`);
  process.exit(0);
}

const webDir = args.find(arg => !arg.startsWith('--')) ?? process.env.OLIBIA_WEB_DIR;
if (!webDir) fail('indica la ruta de olibia-web como argumento o en OLIBIA_WEB_DIR');

const sourcePath = join(resolve(webDir), SOURCE_FILE);
if (!existsSync(sourcePath)) fail(`no existe ${sourcePath}`);

const text = readFileSync(sourcePath, 'utf8');
let record;
try {
  record = hashRecordOf(text);
} catch {
  fail('el manifiesto no es JSON válido o no tiene la forma esperada');
}

writeFileSync(TARGET_FILE, text);
writeFileSync(HASH_FILE, `${JSON.stringify(record, null, 2)}\n`);
process.stdout.write(
  `sync-catalog: ${record.components} componentes, huella ${record.sha256.slice(0, 12)}\n` +
    'sync-catalog: ahora corre `pnpm --filter olibia generate` para regenerar los componentes\n'
);
