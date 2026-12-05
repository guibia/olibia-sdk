import Link from 'next/link';
import { RiArrowLeftLine, RiArrowRightLine } from '@remixicon/react';
import type { NavEntry } from '@/lib/navigation';

interface PageNavProps {
  previous?: NavEntry;
  next?: NavEntry;
}

/** Anterior y siguiente, al pie de la página, en el orden del menú. */
export function PageNav({ previous, next }: PageNavProps) {
  if (!previous && !next) return null;
  return (
    <nav className="page-nav" aria-label="Anterior y siguiente">
      {previous ? (
        <Link href={previous.href} className="page-nav-card" rel="prev">
          <RiArrowLeftLine size={16} aria-hidden />
          <span className="page-nav-title">{previous.title}</span>
          <span className="page-nav-label">Anterior</span>
        </Link>
      ) : null}
      {next ? (
        <Link href={next.href} className="page-nav-card" rel="next">
          <RiArrowRightLine size={16} aria-hidden />
          <span className="page-nav-title">{next.title}</span>
          <span className="page-nav-label">Siguiente</span>
        </Link>
      ) : null}
    </nav>
  );
}
