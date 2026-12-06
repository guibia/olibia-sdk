import type { IconName } from '@/components/icons';

/**
 * Si lo que depende del servidor de Olibia ya está abierto.
 *
 * - `preview`: todavía no. Las páginas llevan la nota de `<PreviewNote>`.
 * - `live`: ya está abierto. Las notas desaparecen de las páginas, del
 *   buscador, de `llms-full.txt` y de la versión en Markdown.
 */
export type ApiStatus = 'preview' | 'live';

/**
 * El interruptor, en un solo lugar. Se cambia aquí o, sin tocar el código,
 * con la variable de entorno `NEXT_PUBLIC_API_STATUS`. Después de cambiarlo
 * hay que compilar de nuevo: las notas se quitan al compilar cada página.
 */
const API_STATUS: ApiStatus = 'preview';

function resolveApiStatus(): ApiStatus {
  const value = process.env.NEXT_PUBLIC_API_STATUS;
  return value === 'live' || value === 'preview' ? value : API_STATUS;
}

/**
 * Datos del sitio que no dependen de una página: nombre, enlaces de la barra
 * superior y del pie de la barra lateral.
 */
export const site = {
  /** El rótulo junto al isotipo. */
  name: 'Docs',
  /** El título del sitio para el navegador y para los agentes. */
  title: 'Documentación de Olibia',
  description:
    'Aprende a construir sobre Olibia: sin código, con el SDK y con la API.',
  /**
   * La dirección pública del sitio, sin barra final. Se usa para los enlaces
   * absolutos de `llms.txt`. Sin ella, los enlaces salen relativos.
   */
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? '').replace(/\/+$/, ''),
  /** Ver `ApiStatus`. Lo leen `<PreviewNote>`, `source.config.ts` y `lib/markdown.ts`. */
  apiStatus: resolveApiStatus(),
  /** El texto de `<PreviewNote />` cuando la página no escribe uno propio. */
  previewNote: 'La API pública todavía no está abierta. Esta página describe cómo va a funcionar.',
  /** La llamada a la acción de la barra superior. */
  cta: {
    label: 'Abrir Olibia',
    href: process.env.NEXT_PUBLIC_OLIBIA_URL ?? 'https://olibia.com',
  },
} as const;

/**
 * El contrato OpenAPI de la API, como archivo. Lo escribe
 * `pnpm --filter docs gen:api` en `public/openapi/`, a partir de la misma
 * copia del contrato de la que sale la referencia.
 */
export const openApiContract = {
  yaml: '/openapi/olibia-v1.yaml',
  json: '/openapi/olibia-v1.json',
} as const;

/**
 * Las secciones del sitio. Se eligen en el pie de la barra lateral y cada una
 * tiene su propio menú arriba.
 *
 * - `developers` es todo lo que ya está escrito y vive en la raíz (`/`), para
 *   no cambiar ninguna dirección que ya circule.
 * - `docs` y `learn` todavía no tienen páginas: muestran su estado vacío.
 *   Cuando tengan contenido, sus páginas viven bajo `href` y su menú se suma
 *   en `lib/navigation.ts`.
 * - `docs` se divide en áreas (`areas`), cada una con su portada vacía por
 *   ahora: `/docs/general`, `/docs/crm`, etc.
 * - `changelog` y `now` son páginas propias (`app/changelog`, `app/now`): lo
 *   nuevo de Olibia por producto y lo último del equipo.
 */
export type SpaceKey = 'docs' | 'developers' | 'learn' | 'changelog' | 'now';

/**
 * Un área dentro de una sección. Documentación se divide por producto
 * (General, CRM, Servicio al cliente, Analytics): cada área tiene su portada
 * en `href` y, mientras no tenga páginas, su estado vacío.
 */
export interface SpaceArea {
  key: string;
  title: string;
  href: string;
  icon: IconName;
  /** La línea del estado vacío. */
  summary: string;
}

export interface Space {
  key: SpaceKey;
  title: string;
  href: string;
  icon: IconName;
  /** Si ya tiene páginas. Sin ellas, la sección muestra su estado vacío. */
  ready: boolean;
  /** La línea del estado vacío. */
  summary: string;
  /**
   * Las áreas de la sección. Con ellas, el menú de arriba de la barra lista
   * las áreas, y la dirección de la sección lleva a la primera (`redirects`
   * en `next.config.mjs`).
   */
  areas?: SpaceArea[];
}

export const spaces: Space[] = [
  {
    key: 'docs',
    title: 'Documentación',
    href: '/docs',
    icon: 'docs',
    ready: false,
    summary: 'Aquí va a vivir la guía para usar Olibia en el día a día. Todavía la estamos escribiendo.',
    areas: [
      {
        key: 'general',
        title: 'General',
        href: '/docs/general',
        icon: 'compass',
        summary: 'Aquí va a vivir lo básico para usar Olibia en el día a día. Todavía lo estamos escribiendo.',
      },
      {
        key: 'crm',
        title: 'CRM',
        href: '/docs/crm',
        icon: 'contacts',
        summary: 'Aquí va a vivir la guía del CRM de Olibia. Todavía la estamos escribiendo.',
      },
      {
        key: 'customer-service',
        title: 'Servicio al cliente',
        href: '/docs/customer-service',
        icon: 'support',
        summary: 'Aquí va a vivir la guía de servicio al cliente en Olibia. Todavía la estamos escribiendo.',
      },
      {
        key: 'analytics',
        title: 'Analytics',
        href: '/docs/analytics',
        icon: 'chart',
        summary: 'Aquí va a vivir la guía de Analytics en Olibia. Todavía la estamos escribiendo.',
      },
    ],
  },
  {
    key: 'developers',
    title: 'Developers',
    href: '/',
    icon: 'code',
    ready: true,
    summary: site.description,
  },
  {
    key: 'learn',
    title: 'Aprende',
    href: '/learn',
    icon: 'play',
    ready: false,
    summary:
      'Aquí van a estar los cursos y los videos cortos para sacarle el máximo a Olibia. Todavía los estamos preparando.',
  },
  {
    key: 'changelog',
    title: 'Changelog',
    href: '/changelog',
    icon: 'history',
    ready: true,
    summary: 'Lo nuevo en Olibia, producto por producto.',
  },
  {
    key: 'now',
    title: 'Ahora',
    href: '/now',
    icon: 'news',
    ready: true,
    summary: 'Lanzamientos, notas del equipo y lo último del changelog.',
  },
];

/** La sección de una ruta: la que tiene su prefijo, o Developers, que vive en la raíz. */
export function findSpace(pathname: string): Space {
  const match = spaces.find(
    (space) => space.href !== '/' && (pathname === space.href || pathname.startsWith(`${space.href}/`)),
  );
  return match ?? spaces.find((space) => space.key === 'developers')!;
}

/** El área de una ruta dentro de su sección, si la sección tiene áreas. */
export function findArea(space: Space, pathname: string): SpaceArea | undefined {
  return space.areas?.find((area) => pathname === area.href || pathname.startsWith(`${area.href}/`));
}

/** Una sección por su clave. */
export function getSpace(key: SpaceKey): Space {
  return spaces.find((space) => space.key === key)!;
}

/**
 * El último enlace del pie. Por defecto, los issues del repo del SDK: es un
 * canal público y atendido para quien construye. La dirección se cambia sin
 * tocar el código con `NEXT_PUBLIC_SUPPORT_URL` (un formulario, una página o
 * un `mailto:`).
 */
export const supportLink = {
  title: 'Pedir ayuda',
  href: process.env.NEXT_PUBLIC_SUPPORT_URL ?? 'https://github.com/guibia/olibia-sdk/issues',
  icon: 'support',
} as const satisfies { title: string; href: string; icon: IconName };
