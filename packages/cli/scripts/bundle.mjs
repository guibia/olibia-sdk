// Empaqueta el CLI en un solo archivo, `dist/bundle/cli.js`, que es el que
// viaja dentro del paquete `olibia` (su `dist/cli.js`). Trae adentro el
// protocolo y su esquema; lo que es de terceros de verdad queda afuera y lo
// declara `olibia` como dependencia.

import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

/** Lo que el CLI necesita instalado al lado: va en las dependencias de `olibia`. */
export const CLI_EXTERNALS = ['esbuild', 'fflate', 'typescript'];

export const bundleCli = async (outfile = join(root, 'dist', 'bundle', 'cli.js')) => {
  mkdirSync(dirname(outfile), { recursive: true });
  await build({
    absWorkingDir: root,
    entryPoints: [join(root, 'src', 'index.ts')],
    outfile,
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node20',
    external: CLI_EXTERNALS,
    legalComments: 'none',
    charset: 'utf8',
    logLevel: 'warning'
  });
  return outfile;
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await bundleCli();
}
