import { navEntries, navigation, type NavEntry } from '@/lib/navigation';
import { getPageBySlug } from '@/lib/source';

/** Los textos de la portada. */
export const home = {
  title: 'Documentación de Olibia',
  summary: 'Conoce las formas de construir sobre Olibia y cómo usar cada una.',
  /**
   * Las páginas de «Lo más visto», en orden: la entrada a la documentación y
   * la primera página de cada camino, en el orden del menú (apps sin código,
   * API y SDK).
   */
  popular: ['start-guide', 'no-code/custom-actions', 'api/introduction', 'sdk/first-app'],
  /**
   * «Explora» muestra las páginas de primer nivel de cada grupo del menú. De
   * estas, además, sus subpáginas: son las que explican la base.
   */
  exploreChildrenOf: ['start-guide'],
} as const;

export interface HomeCard extends NavEntry {
  text: string;
}

export interface HomeGroup {
  title: string;
  cards: HomeCard[];
}

export interface HomeSection {
  title: string;
  /** Una sola rejilla de tarjetas. */
  cards?: HomeCard[];
  /** O varias, cada una con el nombre de su grupo del menú. */
  groups?: HomeGroup[];
}

/** Una tarjeta por página ya escrita. Las que siguen pendientes no salen. */
function toCard(entry: NavEntry | undefined): HomeCard | undefined {
  if (!entry) return undefined;
  const data = getPageBySlug(entry.slug)?.data;
  // Ni las pendientes ni las páginas por etiqueta de la referencia: esas se abren desde «Referencia».
  if (!data || data.pending || data.reference) return undefined;
  return { ...entry, text: data.short ?? data.description };
}

const entryOf = (slug: string): NavEntry | undefined => navEntries.find((entry) => entry.slug === slug);
const present = <T,>(value: T | undefined): value is T => value !== undefined;

/**
 * Las secciones de la portada. «Lo más visto» es una lista corta, elegida a
 * mano. «Explora» se llena sola y sigue el menú: un grupo por cada grupo del
 * menú, con sus páginas de primer nivel en el mismo orden.
 */
export function getHomeSections(): HomeSection[] {
  const popular = home.popular.map((slug) => toCard(entryOf(slug))).filter(present);
  const withChildren: readonly string[] = home.exploreChildrenOf;

  const groups = navigation
    .map((group) => ({
      title: group.title,
      cards: group.items
        .flatMap((item) => [item.slug, ...(withChildren.includes(item.slug) ? (item.children ?? []).map((child) => child.slug) : [])])
        .map((slug) => toCard(entryOf(slug)))
        .filter(present),
    }))
    .filter((group) => group.cards.length > 0);

  return [
    ...(popular.length > 0 ? [{ title: 'Lo más visto', cards: popular }] : []),
    ...(groups.length > 0 ? [{ title: 'Explora', groups }] : []),
  ];
}
