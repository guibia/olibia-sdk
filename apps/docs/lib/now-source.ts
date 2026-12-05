import { readFileSync } from 'node:fs';
import path from 'node:path';
import { posts } from 'collections/server';
import type { NowPost } from '@/lib/now';

/**
 * Las publicaciones de «Ahora», leídas de `content/now/`. Solo para el
 * servidor: las piezas del navegador reciben la lista ya armada.
 */

type PostEntry = (typeof posts)[number];

/** Palabras por minuto de una lectura tranquila en español. */
const WORDS_PER_MINUTE = 200;

function slugOf(entry: PostEntry): string {
  return entry.info.path.replace(/\.mdx?$/, '');
}

/** Minutos de lectura: las palabras del archivo, sin su encabezado ni sus etiquetas. */
function readingMinutes(entry: PostEntry): number {
  const raw = readFileSync(path.join(process.cwd(), 'content/now', entry.info.path), 'utf8');
  const text = raw.replace(/^---[\s\S]*?---/, '').replace(/<[^>]+>/g, ' ');
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}

function toPost(entry: PostEntry): NowPost {
  return {
    slug: slugOf(entry),
    title: entry.title,
    summary: entry.summary,
    category: entry.category,
    author: entry.author,
    date: entry.date,
    art: entry.art,
    minutes: readingMinutes(entry),
  };
}

const entries = [...posts].sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
const list = entries.map(toPost);

/** Todas las publicaciones, de la más nueva a la más vieja. */
export function getNowPosts(): NowPost[] {
  return list;
}

/** Una publicación con su contenido. */
export function getNowPost(slug: string) {
  const index = list.findIndex((post) => post.slug === slug);
  const entry = entries[index];
  const post = list[index];
  if (!entry || !post) return undefined;
  return { post, body: entry.body, docs: entry.docs };
}

/** Las que siguen a una publicación (más viejas); al llegar al final, vuelve a las más nuevas. */
export function getMorePosts(slug: string, count: number): NowPost[] {
  const index = list.findIndex((post) => post.slug === slug);
  const rest = [...list.slice(index + 1), ...list.slice(0, Math.max(0, index))];
  return rest.slice(0, count);
}
