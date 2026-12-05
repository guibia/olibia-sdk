#!/usr/bin/env node
// El comando `olibia`. El código vive en `packages/cli`; al compilar este
// paquete queda en `dist/cli/`. Si ese módulo exporta `run`, se le pasan los
// argumentos y su número es el código de salida; si no, importarlo alcanza.

const cli = await import('../dist/cli/cli.js');

if (typeof cli.run === 'function') {
  process.exitCode = await cli.run(process.argv.slice(2));
}
