import type { IconColor, IconName } from '../client/components.generated';

// ── `olibia.config.ts` ──────────────────────────────────────────────────────
//
// Lo que otros SDK guardan en una consola aparte va en el proyecto: se revisa
// en el PR y viaja con la versión. Son valores fijos: el CLI los copia al
// manifiesto que genera.

/** Un permiso que la app pide, como `records:read`. Recorta lo que la persona puede; nunca lo amplía. */
export type Scope = `${string}:${string}`;

/** Una credencial que la app necesita. El valor se carga en Olibia, nunca en el proyecto. */
export interface ConnectionConfig {
  /** Identifica la conexión, en kebab-case. */
  key: string;
  /** El nombre que ve quien la configura. */
  label: string;
  kind: 'secret' | 'oauth2';
  /** Una sola para el espacio, o una por persona. */
  scope: 'workspace' | 'user';
}

export interface OlibiaConfig {
  /** Identifica la app. En kebab-case. Es lo único que no cambia nunca. */
  slug: string;
  /** El nombre que ve la persona. */
  name: string;
  description?: string;
  icon?: { name: IconName; color?: IconColor };
  /** Los permisos que la app pide. */
  scopes?: readonly Scope[];
  /**
   * A dónde puede salir la app: `https://host` o `https://host/prefijo`, sin
   * comodines. Olibia lo hace cumplir.
   */
  permittedHosts?: {
    /** Destinos de `fetch`. */
    fetch?: readonly string[];
    /** Orígenes de las imágenes de `Image` y `Avatar`. */
    images?: readonly string[];
    /** Destinos de `Link`. */
    links?: readonly string[];
  };
  connections?: readonly ConnectionConfig[];
  /**
   * La app usa la API sin que una persona la esté usando: desde su propio
   * servidor, con las credenciales de la app y los alcances de `scopes`.
   * Quien administra lo acepta al instalar. Con esto la app puede no tener
   * ninguna página ni extensión.
   */
  appToken?: boolean;
}

/** Declara la configuración de la app. Va como exportación por defecto de `olibia.config.ts`. */
export const defineConfig = <const T extends OlibiaConfig>(config: T): T => config;
