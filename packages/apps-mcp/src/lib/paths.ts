import { existsSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { ToolError } from '../tools/types';

// ── Qué carpetas puede tocar una herramienta ────────────────────────────────
//
// Las herramientas que leen o escriben en el disco trabajan sobre una carpeta:
//
//   - Sin `path`, la carpeta donde arrancó el servidor.
//   - Con un `path` relativo, una carpeta dentro de esa. Una ruta que sale de
//     ahí (`../otra`, o un enlace que apunta afuera) se rechaza.
//   - Con un `path` absoluto, esa carpeta: es una decisión explícita del
//     agente, y es la única forma de trabajar fuera de donde arrancó.
//
// Nada se escribe fuera de la carpeta resuelta.

const CONFIG_FILE = 'olibia.config.ts';

const ASK_ABSOLUTE = 'Para trabajar en otra carpeta, pasa su ruta absoluta.';

const isInside = (base: string, target: string): boolean => {
  const rel = relative(base, target);
  return rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel));
};

/** La ruta real de lo que ya existe de una ruta: la carpeta más cercana, hacia arriba, que está en el disco. */
const realOfExisting = (path: string): string => {
  let current = path;
  for (;;) {
    if (existsSync(current)) return realpathSync(current);
    const parent = dirname(current);
    if (parent === current) return current;
    current = parent;
  }
};

const isDirectory = (path: string): boolean => {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
};

export interface ResolvedPath {
  /** La ruta absoluta. */
  path: string;
  /** Si el agente la pasó como ruta absoluta. */
  explicit: boolean;
}

/**
 * Resuelve el `path` de una herramienta. Lanza `ToolError` si la ruta es
 * relativa y sale de la carpeta donde arrancó el servidor.
 */
export const resolveInside = (cwd: string, input: string | undefined, what = '`path`'): ResolvedPath => {
  const value = input?.trim() ?? '';
  if (value === '') return { path: resolve(cwd), explicit: false };
  if (value.includes('\0')) {
    throw new ToolError('invalid_path', `${what} no es una ruta válida.`, 'Pasa la ruta de una carpeta, sin caracteres de control.');
  }
  if (isAbsolute(value)) return { path: resolve(value), explicit: true };

  const base = resolve(cwd);
  const target = resolve(base, value);
  // Por nombre (`../otra`) y por destino real (un enlace dentro de la carpeta que apunta afuera).
  if (!isInside(base, target) || !isInside(realOfExisting(base), realOfExisting(target))) {
    throw new ToolError(
      'path_outside_root',
      `${what} (\`${value}\`) sale de la carpeta donde arrancó el MCP Olibia: Creador de Apps (\`${base}\`).`,
      `Pasa una ruta dentro de esa carpeta. ${ASK_ABSOLUTE}`
    );
  }
  return { path: target, explicit: false };
};

/** La carpeta más cercana, hacia arriba y sin pasar de `limit`, que tiene `olibia.config.ts`. */
const nearestProject = (from: string, limit: string | null): string | null => {
  let current = from;
  for (;;) {
    if (existsSync(join(current, CONFIG_FILE))) return current;
    const parent = dirname(current);
    if (parent === current || (limit !== null && !isInside(limit, parent))) return null;
    current = parent;
  }
};

/**
 * La raíz de la app sobre la que trabaja una herramienta. Si `path` apunta
 * adentro de una app (`src/app`), sube hasta su raíz. No exige que la app esté
 * completa: de eso avisa la validación.
 */
export const resolveProjectRoot = (cwd: string, input: string | undefined): string => {
  const { path, explicit } = resolveInside(cwd, input);
  if (!existsSync(path)) {
    throw new ToolError(
      'path_not_found',
      `No existe la carpeta \`${path}\`.`,
      'Pasa en `path` la raíz de la app: la carpeta que tiene `olibia.config.ts`. Si la app todavía no existe, créala con `create_app`.'
    );
  }
  if (!isDirectory(path)) {
    throw new ToolError('not_a_directory', `\`${path}\` no es una carpeta.`, 'Pasa en `path` la raíz de la app: la carpeta que tiene `olibia.config.ts`.');
  }
  // Con una ruta relativa no se sube más allá de donde arrancó el servidor.
  return nearestProject(path, explicit ? null : resolve(cwd)) ?? path;
};

/** Lo mismo que `resolveProjectRoot`, pero la carpeta tiene que ser una app: tener `olibia.config.ts`. */
export const requireProjectRoot = (cwd: string, input: string | undefined): string => {
  const root = resolveProjectRoot(cwd, input);
  if (!existsSync(join(root, CONFIG_FILE))) {
    throw new ToolError(
      'not_an_olibia_app',
      `\`${root}\` no es una app de Olibia: no tiene \`${CONFIG_FILE}\`.`,
      'Pasa en `path` la raíz de la app. Si la app todavía no existe, créala con `create_app`.'
    );
  }
  return root;
};

/** Una ruta dentro de una app, para escribir. Nunca sale de la raíz. */
export const insideProject = (root: string, file: string): string => {
  const target = resolve(root, file);
  if (!isInside(root, target) || !isInside(realOfExisting(root), realOfExisting(target))) {
    throw new ToolError('path_outside_root', `\`${file}\` sale de la carpeta de la app (\`${root}\`).`, 'Usa una ruta dentro de la app.');
  }
  return target;
};
