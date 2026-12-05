import { notFound } from 'next/navigation';
import { buildLlmsIndex } from '@/lib/llms';
import { pageToMarkdown } from '@/lib/markdown';
import { source } from '@/lib/source';

// Cada página como Markdown. `next.config.mjs` reescribe `/<página>.md` hacia
// esta ruta, y todo se genera al compilar.
export const revalidate = false;
export const dynamicParams = false;

export function generateStaticParams() {
  // Sin segmentos es la portada, que no es un archivo de contenido.
  return [...source.generateParams(), { slug: [] }];
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params;
  const headers = { 'Content-Type': 'text/markdown; charset=utf-8' };
  // El Markdown de la portada es el índice del sitio.
  if (slug.length === 0) return new Response(buildLlmsIndex(), { headers });

  const page = source.getPage(slug);
  if (!page) notFound();
  return new Response(await pageToMarkdown(page), { headers });
}
