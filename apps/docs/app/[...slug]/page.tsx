import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PageIndex } from '@/components/page-index';
import { PageNav } from '@/components/page-nav';
import { findNeighbours } from '@/lib/navigation';
import { source } from '@/lib/source';
import { getMDXComponents } from '@/mdx-components';

interface PageProps {
  params: Promise<{ slug: string[] }>;
}

// Solo existen las páginas del contenido: cualquier otra ruta es un 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return source.generateParams();
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const page = source.getPage(slug);
  if (!page) return {};
  return {
    title: page.data.title,
    description: page.data.description,
    alternates: { types: { 'text/markdown': `${page.url}.md` } },
  };
}

/**
 * Una página de la documentación: título, resumen, contenido, anterior y
 * siguiente; a la derecha, el índice de la página.
 */
export default async function DocsPage({ params }: PageProps) {
  const { slug } = await params;
  const page = source.getPage(slug);
  if (!page) notFound();

  const Content = page.data.body;
  const { previous, next } = findNeighbours(slug.join('/'));

  return (
    <div className={page.data.reference ? 'page-grid is-reference' : 'page-grid'}>
      <article>
        <h1 className="page-title">{page.data.title}</h1>
        <p className="page-summary">{page.data.description}</p>
        <div className="prose">
          <Content components={getMDXComponents()} />
        </div>
        <PageNav previous={previous} next={next} />
      </article>
      <PageIndex items={page.data.toc} />
    </div>
  );
}
