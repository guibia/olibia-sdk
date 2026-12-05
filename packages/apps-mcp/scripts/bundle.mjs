// Empaqueta el MCP Olibia: Creador de Apps en dos archivos, uno por
// transporte. Los datos (documentación, catálogo, índice de la API) van
// adentro de cada uno.
//
//   dist/bundle/stdio/server.js
//     El servidor local: exporta `startStdioServer`. Es el que viaja dentro
//     del paquete `olibia`, al lado del CLI (`dist/cli/apps-mcp/server.js`).
//     Trae adentro el SDK de MCP y zod. El CLI queda afuera: en el paquete
//     publicado ya está en `dist/cli/cli.js`, y de ahí lo importa.
//
//   dist/bundle/remote/remote.js
//     El servidor remoto: exporta `createRemoteHandler`. Lo usa el sitio de
//     documentación en su ruta `/mcp`. No importa nada de Node ni del CLI.

import { mkdirSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, transform } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const outDir = join(root, 'dist', 'bundle');

/**
 * Dónde queda el código del CLI respecto del servidor dentro de `olibia`: el
 * servidor va en `dist/cli/apps-mcp/server.js` y el CLI, en `dist/cli/cli.js`.
 */
export const CLI_IN_PACKAGE = '../cli.js';

/** En el paquete `olibia`, el CLI ya viaja en un archivo: el servidor lo importa de ahí. */
const cliFromPackage = {
  name: 'olibia-cli-from-package',
  setup(context) {
    context.onResolve({ filter: /^@olibia-internal\/cli$/ }, () => ({ path: CLI_IN_PACKAGE, external: true }));
  }
};

/** Lo de `node_modules` va minificado; el código propio queda legible para quien lo revisa. */
const minifyDependencies = {
  name: 'olibia-minify-dependencies',
  setup(context) {
    context.onLoad({ filter: /[\\/]node_modules[\\/].+\.(js|mjs|cjs)$/ }, async args => {
      const source = await readFile(args.path, 'utf8');
      const result = await transform(source, { loader: 'js', minify: true, target: 'es2022', sourcefile: args.path, legalComments: 'none' });
      return { contents: result.code, loader: 'js' };
    });
  }
};

const shared = {
  absWorkingDir: root,
  bundle: true,
  format: 'esm',
  legalComments: 'none',
  charset: 'utf8',
  logLevel: 'warning'
};

export const bundleStdio = async (outfile = join(outDir, 'stdio', 'server.js')) => {
  mkdirSync(dirname(outfile), { recursive: true });
  await build({
    ...shared,
    entryPoints: [join(root, 'src', 'stdio.ts')],
    outfile,
    platform: 'node',
    target: 'node20',
    plugins: [cliFromPackage, minifyDependencies],
    // Las dependencias en CommonJS piden módulos de Node con `require`: en un módulo ES hay que dárselo.
    banner: {
      js: "import { createRequire as __olibiaCreateRequire } from 'node:module';\nconst require = __olibiaCreateRequire(import.meta.url);"
    }
  });
  return outfile;
};

export const bundleRemote = async (outfile = join(outDir, 'remote', 'remote.js')) => {
  mkdirSync(dirname(outfile), { recursive: true });
  await build({
    ...shared,
    entryPoints: [join(root, 'src', 'remote.ts')],
    outfile,
    // Sin nada de Node: corre donde haya `Request` y `Response`.
    platform: 'neutral',
    target: 'es2022',
    mainFields: ['module', 'main'],
    conditions: ['import', 'default'],
    plugins: [minifyDependencies]
  });
  return outfile;
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  rmSync(outDir, { recursive: true, force: true });
  await bundleStdio();
  // Si el servidor remoto importara algo del CLI o de Node, este paso falla: se compila sin Node.
  await bundleRemote();
}
