import Link from 'next/link';
import { NowArt } from '@/components/now/now-art';
import { formatDate } from '@/lib/changelog';
import { nowPostHref, type NowPost } from '@/lib/now';

/** La tarjeta de una publicación: su dibujo, el título, el resumen y quién firma. Abre el artículo. */
export function PostCard({ post }: { post: NowPost }) {
  return (
    <li className="now-cell">
      <Link href={nowPostHref(post.slug)} className="now-card">
        <span className="now-art">
          <NowArt name={post.art} />
        </span>
        <span className="now-card-title">{post.title}</span>
        <span className="now-card-text">{post.summary}</span>
        <span className="now-card-meta">
          {post.author} · <time dateTime={post.date}>{formatDate(post.date)}</time>
        </span>
      </Link>
    </li>
  );
}
