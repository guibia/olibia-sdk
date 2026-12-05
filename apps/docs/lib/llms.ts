import { pageToMarkdown } from '@/lib/markdown';
import { navigation, type NavPage } from '@/lib/navigation';
import { openApiContract, site } from '@/lib/site';
import { getPageBySlug } from '@/lib/source';

/** La dirección del Markdown de una página, absoluta si el sitio tiene dirección pública. */
function markdownUrl(slug: string): string {
  return `${site.url}/${slug}.md`;
}

function indexLine(page: NavPage, indent = ''): string {
  const data = getPageBySlug(page.slug)?.data;
  const pending = data?.pending ? ' (en preparación)' : '';
  return `${indent}- [${page.title}](${markdownUrl(page.slug)}): ${data?.description ?? ''}${pending}`;
}

/** `llms.txt`: el índice de páginas, en el orden del menú, con una línea por página. */
export function buildLlmsIndex(): string {
  const sections = navigation.map((group) => {
    const lines = group.items.flatMap((item) => [
      indexLine(item),
      ...(item.children ?? []).map((child) => indexLine(child, '  ')),
    ]);
    return `## ${group.title}\n\n${lines.join('\n')}`;
  });
  return [
    `# ${site.title}`,
    `> ${site.description}`,
    'Cada página está disponible como Markdown: suma `.md` a su dirección. Todo el contenido escrito, en un solo archivo, está en `/llms-full.txt`. La referencia de la API no va en ese archivo: cada recurso tiene su propia página.',
    `La API entera, como contrato OpenAPI: [YAML](${site.url}${openApiContract.yaml}) y [JSON](${site.url}${openApiContract.json}).`,
    ...sections,
  ].join('\n\n') + '\n';
}

/** `llms-full.txt`: todas las páginas ya escritas, una tras otra. */
export async function buildLlmsFull(): Promise<string> {
  const slugs = navigation.flatMap((group) =>
    group.items.flatMap((item) => [item.slug, ...(item.children ?? []).map((child) => child.slug)]),
  );
  // La referencia por etiqueta no entra: es muy larga y cada página tiene su propio `.md`.
  const pages = slugs.map(getPageBySlug).filter((page) => page !== undefined && !page.data.pending && !page.data.reference);
  const texts = await Promise.all(
    pages.map(async (page) => `${await pageToMarkdown(page!)}\nFuente: ${site.url}${page!.url}\n`),
  );
  return [`# ${site.title}\n\n> ${site.description}\n`, ...texts].join('\n---\n\n');
}
