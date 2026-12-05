#!/usr/bin/env node
// Season Mix para los títulos, si está a mano.
//
// El design system de Olibia usa Season Mix en los títulos de 20 px o más
// (regla R21). La que trae el repo del DS es una versión de prueba con
// licencia comercial: no se puede publicar, así que este repo, que es
// público, no la incluye. Este script la copia desde el repo del DS cuando
// existe en la máquina y escribe `app/fonts.local.css` con su `@font-face`.
// Sin el repo del DS, el archivo queda vacío y los títulos salen en Inter.
//
// Lo que escribe (`public/fonts/season-mix/` y `app/fonts.local.css`) está en
// `.gitignore`. Corre solo antes de `dev` y de `build`.
//
// Uso:
//   node scripts/sync-fonts.mjs
//   OLIBIA_DS_DIR=<ruta-al-repo-del-ds> node scripts/sync-fonts.mjs
//   (sin la variable, busca ../design-system junto a este repo)

import { copyFile, mkdir, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.resolve(here, '..');
const repo = path.resolve(app, '..', '..');
const dsDir = process.env.OLIBIA_DS_DIR ?? path.resolve(repo, '..', 'design-system');
const fontsDir = path.join(dsDir, 'packages', 'ui', 'src', 'styles', 'fonts');
const outDir = path.join(app, 'public', 'fonts', 'season-mix');
const cssFile = path.join(app, 'app', 'fonts.local.css');

/** El peso de cada archivo, por su nombre. Solo hace falta el de 500. */
const WEIGHTS = { Medium: 500 };

async function main() {
  const found = existsSync(fontsDir)
    ? (await readdir(fontsDir)).filter((name) => /^SeasonMix-.*-(\w+)\.woff2$/.test(name))
    : [];
  const faces = [];

  for (const name of found) {
    const style = name.match(/-(\w+)\.woff2$/)?.[1];
    const weight = style ? WEIGHTS[style] : undefined;
    if (!weight) continue;
    await mkdir(outDir, { recursive: true });
    await copyFile(path.join(fontsDir, name), path.join(outDir, name));
    faces.push(
      `@font-face {\n  font-family: 'Season Mix';\n  font-style: normal;\n  font-weight: ${weight};\n  font-display: swap;\n  src: url('/fonts/season-mix/${name}') format('woff2');\n}\n`,
    );
  }

  const header = '/* Lo escribe scripts/sync-fonts.mjs. No se sube al repo. */\n';
  await writeFile(cssFile, header + faces.join('\n'));
  console.warn(
    faces.length > 0
      ? `Season Mix: ${faces.length} archivo(s) desde ${path.relative(repo, fontsDir)}.`
      : 'Season Mix no está a mano: los títulos salen en Inter.',
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
