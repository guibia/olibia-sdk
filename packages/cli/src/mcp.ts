import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CliError } from './issues';

// ── Dónde está el MCP Olibia: Creador de Apps ───────────────────────────────
//
// `olibia mcp` no trae el servidor adentro: lo carga cuando hace falta. Lo
// busca en dos lugares, en este orden:
//
// 1. Al lado del archivo del comando, en `apps-mcp/server.js`. Es donde viaja
//    dentro del paquete `olibia`: `dist/cli/cli.js` y, junto a él,
//    `dist/cli/apps-mcp/server.js`.
// 2. Como paquete de este repo (`@olibia-internal/apps-mcp`), si está en un
//    `node_modules` desde la carpeta del comando hacia arriba. El paquete no
//    se publica: este camino es para trabajar en el workspace.
//
// Si no está en ninguno, el comando dice que no está instalado.
//
// La búsqueda del paquete se hace a mano y no con `require.resolve`: ese
// también mira `NODE_PATH`, que cambia según cómo se haya lanzado el comando
// (pnpm lo define en sus atajos). Acá el resultado depende solo de dónde está
// el archivo del comando.

/** El paquete del Creador de Apps dentro de este repo. No se publica. */
export const APPS_MCP_PACKAGE = '@olibia-internal/apps-mcp';

/** Dónde queda el servidor respecto del archivo del comando, dentro del paquete `olibia`. */
export const APPS_MCP_BUNDLED_FILE = './apps-mcp/server.js';

/** Lo que el Creador de Apps le ofrece al comando. */
export interface AppsMcpModule {
  /** Arranca el servidor sobre stdio. La promesa se cumple cuando el cliente cierra. */
  startStdioServer: (options: { cwd: string; version: string }) => Promise<void>;
}

export interface AppsMcpLocation {
  /** La dirección del módulo, lista para `import()`. */
  url: string;
  /** `bundled`: al lado del comando. `workspace`: el paquete de este repo. */
  source: 'bundled' | 'workspace';
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** La carpeta del paquete en el `node_modules` más cercano, de `dir` hacia arriba. */
const findPackageDir = (dir: string): string | null => {
  let current = dir;
  for (;;) {
    const candidate = join(current, 'node_modules', ...APPS_MCP_PACKAGE.split('/'));
    if (existsSync(join(candidate, 'package.json'))) return realpathSync(candidate);
    const parent = dirname(current);
    if (parent === current) return null;
    current = parent;
  }
};

/** El archivo de entrada del paquete, según su `package.json`. `null` si no está compilado. */
const entryOf = (packageDir: string): string | null => {
  let manifest: unknown;
  try {
    manifest = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'));
  } catch {
    return null;
  }
  if (!isRecord(manifest)) return null;
  const { exports, main } = manifest;
  const root = isRecord(exports) ? (exports['.'] ?? exports) : exports;
  const target = isRecord(root) ? (root.import ?? root.default) : root;
  const relative = typeof target === 'string' ? target : typeof main === 'string' ? main : 'index.js';
  const entry = join(packageDir, relative);
  return existsSync(entry) ? entry : null;
};

/**
 * Dónde está el Creador de Apps, o `null` si no está instalado. `from` es la
 * dirección del archivo del comando: por defecto, este mismo.
 */
export const findAppsMcp = (from: string = import.meta.url): AppsMcpLocation | null => {
  const bundled = new URL(APPS_MCP_BUNDLED_FILE, from);
  if (existsSync(fileURLToPath(bundled))) return { url: bundled.href, source: 'bundled' };
  const packageDir = findPackageDir(dirname(fileURLToPath(from)));
  const entry = packageDir ? entryOf(packageDir) : null;
  return entry ? { url: pathToFileURL(entry).href, source: 'workspace' } : null;
};

/**
 * El Creador de Apps, cargado. `null` si no está instalado. Si está pero no se puede
 * cargar, lanza: eso es un paquete roto, no uno que falta.
 */
export const loadAppsMcp = async (from: string = import.meta.url): Promise<AppsMcpModule | null> => {
  const location = findAppsMcp(from);
  if (!location) return null;
  let loaded: Partial<AppsMcpModule>;
  try {
    loaded = (await import(location.url)) as Partial<AppsMcpModule>;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new CliError('apps_mcp_failed', `El MCP Olibia: Creador de Apps está instalado pero no se pudo cargar: ${reason}`);
  }
  if (typeof loaded.startStdioServer !== 'function') {
    throw new CliError('apps_mcp_failed', 'El MCP Olibia: Creador de Apps está instalado pero no trae `startStdioServer`: vuelve a instalar `olibia`.');
  }
  return { startStdioServer: loaded.startStdioServer };
};
