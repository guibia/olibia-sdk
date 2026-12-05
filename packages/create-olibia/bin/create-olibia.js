#!/usr/bin/env node
// `npm create olibia@latest <slug>`: crea una app de Olibia.
//
// No trae lógica propia: corre `olibia init` con los mismos argumentos. La
// plantilla y el saludo viven en el paquete `olibia`, que es el que la app
// nueva va a usar después.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);

let binary;
try {
  const manifestPath = require.resolve('olibia/package.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const relative = typeof manifest.bin === 'string' ? manifest.bin : manifest.bin?.olibia;
  if (typeof relative !== 'string') throw new Error('sin binario');
  binary = join(dirname(manifestPath), relative);
} catch {
  process.stderr.write('  No se encontró el paquete `olibia`. Prueba de nuevo con `npm create olibia@latest <slug>`.\n');
  process.exit(1);
}

const result = spawnSync(process.execPath, [binary, 'init', ...process.argv.slice(2)], { stdio: 'inherit' });
if (result.error) {
  process.stderr.write(`  No se pudo correr \`olibia init\`: ${result.error.message}\n`);
  process.exit(1);
}
process.exit(result.status ?? 1);
