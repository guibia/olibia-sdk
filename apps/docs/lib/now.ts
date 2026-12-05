/**
 * «Ahora»: el blog de Olibia. Lanzamientos, notas del equipo y lo último del
 * changelog.
 *
 * Cada publicación es un archivo en `content/now/` (ver `postSchema` en
 * `source.config.ts`). Aquí viven solo los tipos y las listas que también
 * usan las piezas del navegador; el contenido se lee en `lib/now-source.ts`.
 */

/** Las pestañas de «Ahora». «Changelog» no filtra: lleva a su página. */
export const nowCategories = [
  { key: 'launch', title: 'Lanzamientos' },
  { key: 'team', title: 'Del equipo' },
  { key: 'community', title: 'De la comunidad' },
  { key: 'press', title: 'Prensa' },
] as const;

export type NowCategory = (typeof nowCategories)[number]['key'];

export const NOW_CATEGORY_KEYS = ['launch', 'team', 'community', 'press'] as const satisfies readonly NowCategory[];

/** Los dibujos disponibles: ilustraciones de línea, propias del sitio. */
export const NOW_ARTS = ['windows', 'prompt', 'blocks', 'graph', 'table', 'steps', 'lock', 'timeline', 'chat'] as const;

export type NowArt = (typeof NOW_ARTS)[number];

/** Lo que se sabe de una publicación sin abrirla: alcanza para su tarjeta, el menú y las migas. */
export interface NowPost {
  /** El nombre de su archivo: su dirección es `/now/<slug>`. */
  slug: string;
  title: string;
  summary: string;
  category: NowCategory;
  author: string;
  /** La fecha en ISO (`2026-12-03`). */
  date: string;
  art: NowArt;
  /** Minutos de lectura, redondeados hacia arriba. */
  minutes: number;
}

export function getNowCategory(key: NowCategory) {
  return nowCategories.find((category) => category.key === key)!;
}

/** La dirección de una publicación. */
export function nowPostHref(slug: string): string {
  return `/now/${slug}`;
}
