import type { IconName } from '@/components/icons';
import referencePages from '@/lib/api/generated/nav.json';

/**
 * El menú del sitio en un solo lugar: grupos, páginas, subpáginas e íconos.
 * Sigue la tabla «Organización del menú» de DESIGN.md.
 *
 * - `slug` es la ruta de la página sin la barra inicial y coincide con el
 *   archivo en `content/docs/` (`sdk/places` es `content/docs/sdk/places/index.mdx`
 *   o `content/docs/sdk/places.mdx`).
 * - `title` es el rótulo del menú y de las migas. El título grande de la
 *   página sale del frontmatter del archivo.
 * - Las subpáginas (`children`) solo se ven bajo su página cuando está activa.
 *
 * Al arrancar, `lib/source.ts` revisa que cada entrada tenga su archivo y que
 * no quede ningún archivo fuera del menú.
 */

export interface NavPage {
  title: string;
  slug: string;
}

export interface NavItem extends NavPage {
  icon: IconName;
  children?: NavPage[];
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export const navigation: NavGroup[] = [
  {
    title: 'Empezar',
    items: [
      {
        title: 'Guía de inicio',
        slug: 'start-guide',
        icon: 'graduation',
        children: [
          { title: 'Conceptos', slug: 'start-guide/concepts' },
          { title: 'Formas de construir', slug: 'start-guide/ways-to-build' },
        ],
      },
    ],
  },
  {
    title: 'Apps sin código',
    items: [
      { title: 'Acciones personalizadas', slug: 'no-code/custom-actions', icon: 'bolt' },
      { title: 'Tablas de relación', slug: 'no-code/relation-tables', icon: 'table' },
      { title: 'Webviews', slug: 'no-code/webviews', icon: 'window' },
      { title: 'Apps con Oli', slug: 'no-code/apps-with-oli', icon: 'sparkle' },
    ],
  },
  {
    title: 'API',
    items: [
      { title: 'Introducción', slug: 'api/introduction', icon: 'book' },
      { title: 'Autenticación', slug: 'api/authentication', icon: 'key' },
      {
        title: 'Convenciones',
        slug: 'api/conventions',
        icon: 'ruler',
        children: [
          { title: 'Paginación', slug: 'api/conventions/pagination' },
          { title: 'Errores', slug: 'api/conventions/errors' },
          { title: 'Límites', slug: 'api/conventions/rate-limits' },
          { title: 'Versiones', slug: 'api/conventions/versioning' },
        ],
      },
      { title: 'Filtros', slug: 'api/filters', icon: 'filter' },
      { title: 'Acciones', slug: 'api/actions', icon: 'play' },
      { title: 'Webhooks y eventos', slug: 'api/webhooks-and-events', icon: 'webhook' },
      // Las subpáginas de la referencia las escribe `pnpm --filter docs gen:api`:
      // una por etiqueta del contrato, en su orden.
      { title: 'Referencia', slug: 'api/reference', icon: 'braces', children: referencePages },
    ],
  },
  {
    title: 'SDK',
    items: [
      { title: 'Tu primera app', slug: 'sdk/first-app', icon: 'rocket' },
      { title: 'Estructura del proyecto', slug: 'sdk/project-structure', icon: 'folder' },
      {
        title: 'Lugares',
        slug: 'sdk/places',
        icon: 'layout',
        children: [
          { title: 'Página', slug: 'sdk/places/page' },
          { title: 'Pestaña de registro', slug: 'sdk/places/record-tab' },
          { title: 'Widget', slug: 'sdk/places/widget' },
          { title: 'Acción de registro', slug: 'sdk/places/record-action' },
          { title: 'Acción masiva', slug: 'sdk/places/bulk-action' },
          { title: 'Acción de objeto', slug: 'sdk/places/object-action' },
          { title: 'Comando', slug: 'sdk/places/command' },
          { title: 'Ajustes', slug: 'sdk/places/settings' },
        ],
      },
      { title: 'Componentes', slug: 'sdk/components', icon: 'shapes' },
      { title: 'Formularios', slug: 'sdk/forms', icon: 'form' },
      { title: 'Diálogos y avisos', slug: 'sdk/dialogs-and-toasts', icon: 'bell' },
      { title: 'Navegación', slug: 'sdk/navigation', icon: 'compass' },
      { title: 'Datos', slug: 'sdk/data', icon: 'database' },
      {
        title: 'Servidor',
        slug: 'sdk/server',
        icon: 'server',
        children: [
          { title: 'Llamadas firmadas', slug: 'sdk/server/signed-requests' },
          { title: 'Funciones', slug: 'sdk/server/functions' },
        ],
      },
      { title: 'Conexiones', slug: 'sdk/connections', icon: 'plug' },
      { title: 'CLI', slug: 'sdk/cli', icon: 'terminal' },
      {
        title: 'Publicar',
        slug: 'sdk/publish',
        icon: 'upload',
        children: [
          { title: 'Empaquetar', slug: 'sdk/publish/packaging' },
          { title: 'Subir una app', slug: 'sdk/publish/uploading' },
          { title: 'Chequeos y aprobación', slug: 'sdk/publish/checks-and-approval' },
          { title: 'Versiones', slug: 'sdk/publish/versions' },
          { title: 'Publicar desde CI', slug: 'sdk/publish/ci' },
        ],
      },
    ],
  },
  {
    title: 'IA y agentes',
    items: [
      { title: 'MCP Olibia: Creador de Apps', slug: 'ai/apps-mcp', icon: 'robot' },
      { title: 'MCP Olibia', slug: 'ai/data-mcp', icon: 'stack' },
      { title: 'Construir con agentes', slug: 'ai/building-with-agents', icon: 'cpu' },
      { title: 'Oli', slug: 'ai/oli', icon: 'chat' },
    ],
  },
  {
    title: 'Administración',
    items: [
      {
        title: 'Developers',
        slug: 'admin/developers',
        icon: 'code',
        children: [
          { title: 'Llaves', slug: 'admin/developers/keys' },
          { title: 'Webhooks', slug: 'admin/developers/webhooks' },
          { title: 'Conexiones', slug: 'admin/developers/connections' },
        ],
      },
      { title: 'Permisos y acceso', slug: 'admin/permissions-and-access', icon: 'lock' },
    ],
  },
  {
    title: 'Novedades',
    items: [{ title: 'Novedades', slug: 'release-notes', icon: 'megaphone' }],
  },
];

/** Una página del menú con todo lo que hace falta para ubicarla. */
export interface NavEntry extends NavPage {
  /** La ruta con barra inicial, lista para un enlace. */
  href: string;
  /** El grupo del menú: la primera parte de las migas. */
  group: string;
  icon: IconName;
  /** La página de primer nivel bajo la que aparece, si es una subpágina. */
  parent?: NavPage;
}

/** Todas las páginas en el orden del menú: de aquí salen anterior y siguiente. */
export const navEntries: NavEntry[] = navigation.flatMap((group) =>
  group.items.flatMap((item) => [
    { title: item.title, slug: item.slug, href: `/${item.slug}`, group: group.title, icon: item.icon },
    ...(item.children ?? []).map((child) => ({
      title: child.title,
      slug: child.slug,
      href: `/${child.slug}`,
      group: group.title,
      icon: item.icon,
      parent: { title: item.title, slug: item.slug },
    })),
  ]),
);

const entriesBySlug = new Map(navEntries.map((entry) => [entry.slug, entry]));

/** Normaliza una ruta (`/sdk/cli/`, `sdk/cli`) al slug del menú. */
export function toSlug(pathname: string): string {
  return pathname.replace(/^\/+|\/+$/g, '');
}

export function findNavEntry(pathname: string): NavEntry | undefined {
  return entriesBySlug.get(toSlug(pathname));
}

export function findNeighbours(slug: string): { previous?: NavEntry; next?: NavEntry } {
  const index = navEntries.findIndex((entry) => entry.slug === slug);
  if (index === -1) return {};
  return { previous: navEntries[index - 1], next: navEntries[index + 1] };
}
