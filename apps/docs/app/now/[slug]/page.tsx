import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { RiArrowRightLine } from '@remixicon/react';
import { Aside, PullQuote } from '@/components/now/blocks';
import { NowHeroArt } from '@/components/now/now-art';
import { PostCard } from '@/components/now/post-card';
import { PromptDemo } from '@/components/now/prompt-demo';
import { ReadingProgress } from '@/components/now/reading-progress';
import { OlibiaMark } from '@/components/olibia-mark';
import { formatDate } from '@/lib/changelog';
import { getNowCategory, NOW_ARTS } from '@/lib/now';
import { getMorePosts, getNowPost, getNowPosts } from '@/lib/now-source';
import { getMDXComponents } from '@/mdx-components';

interface PageProps {
  params: Promise<{ slug: string }>;
}

// Solo existen las publicaciones de `content/now/`: cualquier otra ruta es un 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return getNowPosts().map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const found = getNowPost(slug);
  if (!found) return {};
  return { title: found.post.title, description: found.post.summary };
}

const ARTICLE_ID = 'now-article';
/** Cuántos encuadres del fondo hay (`.hero[data-spot]` en `globals.css`). */
const BACKDROP_SPOTS = 4;

/**
 * Un artículo de «Ahora»: encabezado centrado, el dibujo que se traza solo,
 * el texto y, al final, dónde seguir en la documentación y qué leer después.
 * Una línea bajo la barra superior marca el avance.
 */
export default async function NowPostPage({ params }: PageProps) {
  const { slug } = await params;
  const found = getNowPost(slug);
  if (!found) notFound();

  const { post, body: Content, docs } = found;
  const more = getMorePosts(slug, 2);

  return (
    <article id={ARTICLE_ID} className="now-article">
      <ReadingProgress target={ARTICLE_ID} />

      <header className="now-head">
        <p className="now-kicker">
          <span>{getNowCategory(post.category).title}</span>
          <span aria-hidden>·</span>
          <time dateTime={post.date}>{formatDate(post.date)}</time>
          <span aria-hidden>·</span>
          <span>{post.minutes} min de lectura</span>
        </p>
        <h1 className="now-title">{post.title}</h1>
        <p className="now-lead">{post.summary}</p>
        <p className="now-byline">
          <span className="now-byline-mark" aria-hidden>
            <OlibiaMark />
          </span>
          {post.author}
        </p>
      </header>

      <div className="hero now-hero" data-spot={NOW_ARTS.indexOf(post.art) % BACKDROP_SPOTS}>
        <div className="hero-inner">
          <div className="now-hero-panel">
            <NowHeroArt name={post.art} />
          </div>
        </div>
      </div>

      <div className="now-body">
        <div className="prose now-prose">
          <Content components={getMDXComponents({ Aside, PullQuote, PromptDemo })} />
        </div>

        {docs ? (
          <Link href={docs.href} className="now-docs">
            <span>
              <span className="now-docs-kicker">Sigue en la documentación</span>
              <span className="now-docs-title">{docs.label}</span>
            </span>
            <RiArrowRightLine size={16} aria-hidden />
          </Link>
        ) : null}
      </div>

      {more.length > 0 ? (
        <section className="now-more" aria-labelledby="now-more-title">
          <h2 id="now-more-title">Sigue leyendo</h2>
          <ul className="now-grid" data-columns="2">
            {more.map((item) => (
              <PostCard key={item.slug} post={item} />
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}
