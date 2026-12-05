import { createRequire } from 'node:module';
import { join } from 'node:path';
import { CliError } from '../issues';

// TypeScript no viene dentro del CLI: se usa el del proyecto, que es el mismo
// que ve el editor. Si el proyecto no lo tiene, el que acompaña al paquete.

export type TypeScript = typeof import('typescript');

const cache = new Map<string, TypeScript>();

const tryRequire = (from: string): TypeScript | null => {
  try {
    return createRequire(from)('typescript') as TypeScript;
  } catch {
    return null;
  }
};

export const loadTypeScript = (projectRoot: string): TypeScript => {
  const cached = cache.get(projectRoot);
  if (cached) return cached;
  const found = tryRequire(join(projectRoot, 'package.json')) ?? tryRequire(import.meta.url);
  if (!found) {
    throw new CliError(
      'typescript_missing',
      'No se encontró TypeScript en el proyecto. Instálalo con `npm install --save-dev typescript`.'
    );
  }
  cache.set(projectRoot, found);
  return found;
};
