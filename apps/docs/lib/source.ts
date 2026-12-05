import { loader } from 'fumadocs-core/source';
import { docs } from 'collections/server';
import { navEntries } from '@/lib/navigation';

/**
 * El contenido del sitio: cada archivo de `content/docs/` es una página en la
 * raíz (`content/docs/sdk/cli.mdx` es `/sdk/cli`).
 */
export const source = loader({
  baseUrl: '/',
  source: docs.toFumadocsSource(),
});

export type DocsPage = NonNullable<ReturnType<typeof source.getPage>>;

/** La página de un slug del menú (`sdk/cli`). */
export function getPageBySlug(slug: string): DocsPage | undefined {
  return source.getPage(slug.split('/'));
}

/**
 * El menú y el contenido tienen que decir lo mismo. Si una entrada del menú no
 * tiene archivo, o un archivo no está en el menú, el build se detiene acá con
 * el nombre exacto de lo que falta.
 */
function assertNavigationMatchesContent(): void {
  const inContent = new Set(source.getPages().map((page) => page.slugs.join('/')));
  const inMenu = new Set(navEntries.map((entry) => entry.slug));
  const withoutFile = [...inMenu].filter((slug) => !inContent.has(slug));
  const withoutMenu = [...inContent].filter((slug) => !inMenu.has(slug));
  if (withoutFile.length === 0 && withoutMenu.length === 0) return;
  throw new Error(
    [
      'El menú (lib/navigation.ts) y el contenido (content/docs) no coinciden.',
      withoutFile.length > 0 ? `Sin archivo: ${withoutFile.join(', ')}` : '',
      withoutMenu.length > 0 ? `Sin entrada en el menú: ${withoutMenu.join(', ')}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
  );
}

assertNavigationMatchesContent();
