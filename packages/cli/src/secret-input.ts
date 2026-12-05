import { CliError, EXIT } from './issues';

// ── Leer el valor de un secreto ─────────────────────────────────────────────
//
// El valor nunca va como argumento: quedaría en el historial de la terminal y
// en la lista de procesos. Llega por la entrada estándar, de dos maneras:
//
// - por una tubería o una redirección (`olibia secrets set CLAVE < archivo`);
// - escrito a mano cuando el comando lo pide, sin que se vea en pantalla.

/** Lo mínimo de `process.stdin` que hace falta. */
export type StdinLike = NodeJS.ReadableStream & {
  isTTY?: boolean;
  setRawMode?: (mode: boolean) => unknown;
};

const ENTER = new Set(['\r', '\n']);
const END_OF_INPUT = '\u0004';
const INTERRUPT = '\u0003';
const BACKSPACE = new Set(['\u007f', '\b']);

const textOf = (chunk: string | Buffer): string => (typeof chunk === 'string' ? chunk : chunk.toString('utf8'));

/** Todo lo que llega por una tubería, sin el salto de línea del final. */
const readPiped = (stdin: StdinLike): Promise<string> =>
  new Promise((resolve, reject) => {
    let value = '';
    stdin.on('data', (chunk: string | Buffer) => {
      value += textOf(chunk);
    });
    stdin.on('end', () => resolve(value.replace(/\r?\n$/, '')));
    stdin.on('error', reject);
  });

/** Lo que la persona escribe hasta Enter, sin mostrarlo. */
const readHidden = (stdin: StdinLike, setRawMode: (mode: boolean) => unknown): Promise<string> =>
  new Promise((resolve, reject) => {
    let value = '';
    const finish = (error?: Error): void => {
      stdin.removeListener('data', onData);
      setRawMode(false);
      stdin.pause();
      if (error) reject(error);
      else resolve(value);
    };
    const onData = (chunk: string | Buffer): void => {
      for (const character of textOf(chunk)) {
        if (ENTER.has(character) || character === END_OF_INPUT) return finish();
        if (character === INTERRUPT) return finish(new CliError('cancelled', 'Cancelado: no se guardó nada.', EXIT.failed));
        if (BACKSPACE.has(character)) value = value.slice(0, -1);
        else value += character;
      }
    };
    // Sin el modo crudo, la terminal mostraría lo que se escribe.
    setRawMode(true);
    stdin.resume();
    stdin.on('data', onData);
  });

/**
 * El valor de un secreto, leído de la entrada estándar. `prompt` escribe la
 * pregunta cuando hay una persona del otro lado; el valor nunca se escribe.
 */
export const readSecretValue = async (stdin: StdinLike, prompt: (text: string) => void, name: string): Promise<string> => {
  if (stdin.isTTY !== true) return readPiped(stdin);
  const setRawMode = stdin.setRawMode?.bind(stdin);
  if (!setRawMode) {
    throw new CliError(
      'no_hidden_input',
      `Esta terminal no deja escribir sin mostrar. Pasa el valor por la entrada estándar: \`olibia secrets set ${name} < archivo\`.`
    );
  }
  prompt(`  Valor de ${name} (no se muestra al escribir): `);
  try {
    return await readHidden(stdin, setRawMode);
  } finally {
    prompt('\n');
  }
};
