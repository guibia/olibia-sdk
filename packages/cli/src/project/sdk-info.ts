import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isFile } from './paths';

// ── Con qué SDK se compila la app ───────────────────────────────────────────
//
// El manifiesto declara la versión del paquete `olibia` y la huella del
// catálogo de componentes. Salen del `olibia` que el proyecto tiene instalado;
// si no lo tiene, del paquete donde vive este CLI.

export interface OwnPackage {
  name: string;
  version: string;
  dir: string;
}

export interface SdkInfo {
  /** La versión del paquete `olibia`. */
  version: string;
  /** La huella del catálogo de componentes contra el que se compila. */
  catalog: string;
  /** Los íconos del catálogo, si se pudo leer `components.json`. */
  icons: ReadonlySet<string> | null;
  iconColors: ReadonlySet<string> | null;
  /** Si el proyecto tiene `olibia` instalado. */
  installed: boolean;
}

export const SDK_PACKAGE = 'olibia';
const UNKNOWN_CATALOG = 'unknown';

const readJson = (path: string): Record<string, unknown> | null => {
  try {
    const data: unknown = JSON.parse(readFileSync(path, 'utf8'));
    return typeof data === 'object' && data !== null && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

let own: OwnPackage | null = null;

/** El paquete donde vive este archivo: `olibia` cuando está publicado. */
export const ownPackage = (): OwnPackage => {
  if (own) return own;
  let current = dirname(fileURLToPath(import.meta.url));
  for (;;) {
    const data = readJson(join(current, 'package.json'));
    if (data && typeof data.name === 'string' && typeof data.version === 'string') {
      own = { name: data.name, version: data.version, dir: current };
      return own;
    }
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  own = { name: SDK_PACKAGE, version: '0.0.0', dir: dirname(fileURLToPath(import.meta.url)) };
  return own;
};

/** La versión de este CLI. */
export const cliVersion = (): string => ownPackage().version;

const stringSet = (value: unknown): ReadonlySet<string> | null =>
  Array.isArray(value) ? new Set(value.filter((item): item is string => typeof item === 'string')) : null;

interface Catalog {
  sha256: string;
  icons: ReadonlySet<string> | null;
  iconColors: ReadonlySet<string> | null;
}

const readCatalog = (path: string): Catalog | null => {
  const data = readJson(path);
  if (!data) return null;
  const catalog = data.catalog;
  const sha256 =
    typeof catalog === 'object' && catalog !== null && typeof (catalog as { sha256?: unknown }).sha256 === 'string'
      ? (catalog as { sha256: string }).sha256
      : null;
  if (!sha256) return null;
  return { sha256, icons: stringSet(data.icons), iconColors: stringSet(data.iconColors) };
};

/** La carpeta del paquete `olibia` instalado en el proyecto, o `null`. */
export const resolveProjectSdk = (root: string): string | null => {
  try {
    return dirname(createRequire(join(root, 'package.json')).resolve(`${SDK_PACKAGE}/package.json`));
  } catch {
    return null;
  }
};

export const resolveSdkInfo = (root: string): SdkInfo => {
  const projectDir = resolveProjectSdk(root);
  const self = ownPackage();
  const candidates = [projectDir, self.dir].filter((dir): dir is string => dir !== null);

  let version = self.version;
  if (projectDir) {
    const data = readJson(join(projectDir, 'package.json'));
    if (data && typeof data.version === 'string') version = data.version;
  }
  let catalog: Catalog | null = null;
  for (const dir of candidates) {
    const path = join(dir, 'components.json');
    if (!isFile(path)) continue;
    catalog = readCatalog(path);
    if (catalog) break;
  }
  return {
    version,
    catalog: catalog?.sha256 ?? UNKNOWN_CATALOG,
    icons: catalog?.icons ?? null,
    iconColors: catalog?.iconColors ?? null,
    installed: projectDir !== null
  };
};
