// El comando `olibia` mientras el CLI de verdad no está compilado. El paquete
// publicado no trae este archivo: `scripts/build.mjs` pone en `dist/cli.js` el
// CLI de `packages/cli` cuando existe.

import { SDK_VERSION } from './info';

const PLANNED_COMMANDS: readonly (readonly [string, string])[] = [
  ['init', 'Crea una app nueva a partir de la plantilla.'],
  ['add', 'Agrega una extensión, una página o los ajustes al proyecto.'],
  ['dev', 'Sirve la app en local para probarla en Olibia, en modo desarrollador.'],
  ['validate', 'Revisa tipos, carpetas, componentes contra el catálogo y reglas de diseño.'],
  ['build', 'Valida y genera el archivo .olibia para subir.'],
  ['version', 'Crea y lista las versiones de la app.'],
  ['login', 'Inicia sesión en Olibia desde la terminal.'],
  ['logs', 'Muestra los registros de la app.'],
  ['mcp', 'Levanta el MCP Olibia: Creador de Apps para Claude Code o Cursor.']
];

/** Dice la versión y los comandos previstos. Devuelve el código de salida. */
export const run = async (
  argv: readonly string[],
  write: (text: string) => void = text => void process.stdout.write(text)
): Promise<number> => {
  const [first] = argv;
  if (first === '--version' || first === '-v') {
    write(`${SDK_VERSION}\n`);
    return 0;
  }
  const width = Math.max(...PLANNED_COMMANDS.map(([name]) => name.length));
  write(
    [
      `olibia ${SDK_VERSION}`,
      '',
      'El comando todavía está en construcción. Estos son los comandos previstos:',
      '',
      ...PLANNED_COMMANDS.map(([name, summary]) => `  olibia ${name.padEnd(width)}  ${summary}`),
      ''
    ].join('\n')
  );
  // Pedir un comando que todavía no existe es un error; pedir la ayuda, no.
  return first === undefined || first === '--help' || first === '-h' || first === 'help' ? 0 : 1;
};
