import { existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

// Las convenciones de carpetas de una app: el CLI descubre
// todo por dónde está cada archivo, sin un manifiesto escrito a mano.

export const CONFIG_FILE = 'olibia.config.ts';
export const SOURCE_DIR = 'src';
export const APP_DIR = 'src/app';
export const EXTENSIONS_DIR = 'src/app/extensions';
export const PAGES_DIR = 'src/app/pages';
export const SETTINGS_DIR = 'src/app/settings';
export const SETTINGS_SCHEMA_FILE = 'src/app/settings/schema.ts';
export const SETTINGS_PAGE_FILE = 'src/app/settings/page.tsx';
export const EXTENSION_FILES = ['extension.tsx', 'extension.ts'] as const;
export const PAGE_FILES = ['page.tsx', 'page.ts'] as const;
export const SERVER_SUFFIX = '.server.ts';
/** Lo que el CLI genera dentro del proyecto. No va al repo. */
export const WORK_DIR = '.olibia';
export const REGISTER_TYPES_FILE = '.olibia/register.d.ts';
export const OUTPUT_DIR = 'dist';
export const PACKAGE_EXTENSION = '.olibia';

const SKIPPED_DIRS = new Set(['node_modules', 'dist', '.git', WORK_DIR, '.turbo']);

export const toPosix = (path: string): string => (sep === '/' ? path : path.split(sep).join('/'));

/** La ruta de un archivo relativa a la raíz del proyecto, con `/`. */
export const relativeFile = (root: string, file: string): string => toPosix(relative(root, file));

/** Todos los archivos de una carpeta, en orden alfabético. Sin `node_modules` ni carpetas generadas. */
export const walkFiles = (dir: string): string[] => {
  if (!existsSync(dir)) return [];
  const found: string[] = [];
  const visit = (current: string): void => {
    const entries = readdirSync(current, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) {
        if (!SKIPPED_DIRS.has(entry.name)) visit(path);
      } else if (entry.isFile()) {
        found.push(path);
      }
    }
  };
  visit(dir);
  return found;
};

export const isDirectory = (path: string): boolean => {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
};

export const isFile = (path: string): boolean => {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
};

/**
 * La raíz del proyecto: la carpeta más cercana, hacia arriba, que tiene
 * `olibia.config.ts`. Si no hay ninguna, la carpeta desde donde se corre.
 */
export const findProjectRoot = (from: string): string => {
  let current = resolve(from);
  for (;;) {
    if (isFile(join(current, CONFIG_FILE))) return current;
    const parent = dirname(current);
    if (parent === current) return resolve(from);
    current = parent;
  }
};

/** Si una ruta es de una función de servidor (`*.server.ts`). */
export const isServerFile = (file: string): boolean => file.endsWith(SERVER_SUFFIX);

/**
 * El nombre de una función de servidor: su ruta desde `src/`, sin el sufijo.
 * `src/lib/saldo.server.ts` es `lib/saldo`. `null` si el archivo no está bajo `src/`.
 */
export const serverFunctionName = (root: string, file: string): string | null => {
  const rel = relativeFile(join(root, SOURCE_DIR), file);
  if (rel.startsWith('..') || !isServerFile(rel)) return null;
  return rel.slice(0, -SERVER_SUFFIX.length);
};
