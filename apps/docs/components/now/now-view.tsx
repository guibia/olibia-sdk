'use client';

import Link from 'next/link';
import { useState } from 'react';
import { RiArrowRightLine, RiSearchLine } from '@remixicon/react';
import { ProductDot } from '@/components/changelog/product-dot';
import { PostCard } from '@/components/now/post-card';
import { changelog, formatDate } from '@/lib/changelog';
import { nowCategories, type NowCategory, type NowPost } from '@/lib/now';

/** Cuántas entradas del changelog salen en la franja del final. */
const RAIL_SIZE = 4;

/** Para buscar sin que importen las mayúsculas ni las tildes. */
function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

function matches(post: NowPost, query: string): boolean {
  return normalize(`${post.title} ${post.summary} ${post.author}`).includes(query);
}

/** La franja del final: las últimas entregas del changelog, en una línea. */
function ChangelogRail() {
  return (
    <section className="now-rail" aria-labelledby="now-rail-title">
      <h2 id="now-rail-title" className="now-rail-title">
        Changelog
      </h2>
      <ol className="now-rail-list">
        {changelog.slice(0, RAIL_SIZE).map((entry, index) => (
          <li key={entry.date}>
            {/* La más nueva ya está arriba del changelog: se abre la sección desde su título. */}
            <Link href={index === 0 ? '/changelog' : `/changelog#${entry.date}`} className="now-rail-item">
              <span className="now-rail-node" aria-hidden>
                <ProductDot products={entry.products} />
              </span>
              <span className="now-rail-name">{entry.title}</span>
              <span className="now-rail-text">{entry.summary}</span>
              <time className="now-rail-date" dateTime={entry.date}>
                {formatDate(entry.date)}
              </time>
            </Link>
          </li>
        ))}
      </ol>
      <Link href="/changelog" className="now-rail-all">
        Ver todo
        <RiArrowRightLine size={14} aria-hidden />
      </Link>
    </section>
  );
}

/**
 * «Ahora»: el blog de Olibia. Pestañas por tipo de publicación, un buscador,
 * la rejilla de publicaciones (cada una abre su artículo) y, al final, las
 * últimas entregas del changelog.
 */
export function NowView({ posts: allPosts }: { posts: NowPost[] }) {
  const [category, setCategory] = useState<NowCategory | null>(null);
  const [search, setSearch] = useState('');

  const query = normalize(search.trim());
  const posts = allPosts.filter(
    (post) => (category === null || post.category === category) && (query === '' || matches(post, query)),
  );
  const isFiltered = category !== null || query !== '';

  const clear = () => {
    setCategory(null);
    setSearch('');
  };

  return (
    <div className="now">
      <h1 className="home-title">Ahora</h1>

      <div className="now-bar">
        <div className="now-tabs" role="group" aria-label="Tipo de publicación">
          <button type="button" className="now-tab" aria-pressed={category === null} onClick={() => setCategory(null)}>
            Todo
          </button>
          <Link href="/changelog" className="now-tab">
            Changelog
          </Link>
          {nowCategories.map((item) => (
            <button
              key={item.key}
              type="button"
              className="now-tab"
              aria-pressed={category === item.key}
              onClick={() => setCategory(item.key)}
            >
              {item.title}
            </button>
          ))}
        </div>
        <label className="now-search">
          <RiSearchLine size={16} aria-hidden />
          <span className="sr-only">Buscar en Ahora</span>
          <input
            type="search"
            value={search}
            placeholder="Buscar..."
            autoComplete="off"
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
      </div>

      {posts.length > 0 ? (
        <ul className="now-grid">
          {posts.map((post) => (
            <PostCard key={post.slug} post={post} />
          ))}
        </ul>
      ) : (
        <div className="now-empty" role="status">
          <span className="space-empty-icon">
            <RiSearchLine size={20} aria-hidden />
          </span>
          <p className="now-empty-title">
            {query === '' ? 'Todavía no hay publicaciones aquí' : 'Nada coincide con tu búsqueda'}
          </p>
          <p className="now-empty-text">
            {query === '' ? 'Cuando haya una, va a aparecer en esta pestaña.' : 'Prueba con otra palabra o mira todo.'}
          </p>
          <button type="button" className="button button-secondary now-empty-action" onClick={clear}>
            Ver todo
          </button>
        </div>
      )}

      {isFiltered ? null : <ChangelogRail />}
    </div>
  );
}
