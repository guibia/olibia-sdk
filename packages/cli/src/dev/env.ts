import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { isFile } from '../project/paths';

// `.env` y `.env.local` del proyecto, solo para `olibia dev`: son los
// secretos de quien programa, en su máquina. `.env.local` pisa a `.env`, y lo
// que ya está en el entorno de la terminal pisa a los dos.

export const ENV_FILES = ['.env', '.env.local'] as const;

/** Las variables de los archivos `.env` del proyecto. No toca `process.env`. */
export const readEnvFiles = (root: string): Record<string, string> => {
  const values: Record<string, string> = {};
  for (const name of ENV_FILES) {
    const path = join(root, name);
    if (!isFile(path)) continue;
    try {
      for (const [key, value] of Object.entries(parseEnv(readFileSync(path, 'utf8')))) {
        if (typeof value === 'string') values[key] = value;
      }
    } catch {
      // Un archivo `.env` mal escrito no detiene el servidor de desarrollo.
    }
  }
  return values;
};

export interface EnvBinding {
  /** Vuelve a leer los archivos y actualiza `process.env`. */
  reload(): Record<string, string>;
  /** Deja `process.env` como estaba. */
  restore(): void;
}

/**
 * Pone las variables de `.env` en `process.env`, que es donde las leen las
 * funciones de servidor. Lo que ya venía de la terminal no se toca.
 */
export const bindEnv = (root: string, target: NodeJS.ProcessEnv = process.env): EnvBinding => {
  const original = new Set(Object.keys(target));
  let managed = new Set<string>();
  const reload = (): Record<string, string> => {
    const values = readEnvFiles(root);
    for (const key of managed) {
      if (!(key in values)) delete target[key];
    }
    const next = new Set<string>();
    for (const [key, value] of Object.entries(values)) {
      if (original.has(key)) continue;
      target[key] = value;
      next.add(key);
    }
    managed = next;
    return values;
  };
  const restore = (): void => {
    for (const key of managed) delete target[key];
    managed = new Set();
  };
  return { reload, restore };
};
