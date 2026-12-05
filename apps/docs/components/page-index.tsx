'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { AnchorProvider, useActiveAnchor, type TOCItemType } from 'fumadocs-core/toc';

interface PageIndexProps {
  /** Los títulos de la página (H2 y H3), tal como los entrega el contenido. */
  items: TOCItemType[];
}

/**
 * El índice «En esta página»: un riel a la izquierda y una barrita que marca
 * la sección que se está leyendo y sigue el scroll.
 */
export function PageIndex({ items }: PageIndexProps) {
  if (items.length === 0) return <div className="page-index" aria-hidden />;
  return (
    <AnchorProvider toc={items} single>
      <IndexList items={items} />
    </AnchorProvider>
  );
}

function IndexList({ items }: PageIndexProps) {
  // Arriba del todo ningún título está a la vista: se marca el primero.
  const active = useActiveAnchor() ?? items[0]?.url.slice(1);
  const listRef = useRef<HTMLUListElement>(null);
  const [marker, setMarker] = useState<{ top: number; height: number } | null>(null);

  // La barrita toma el lugar del enlace activo: su alto menos 6 px por lado.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || !active) return;
    const measure = () => {
      const link = Array.from(list.querySelectorAll<HTMLElement>('a')).find(
        (element) => element.getAttribute('href') === `#${active}`,
      );
      setMarker(link ? { top: link.offsetTop + 6, height: Math.max(link.offsetHeight - 12, 8) } : null);
      // En un índice largo (la referencia), la sección activa se mantiene a la vista.
      const scroller = list.parentElement;
      if (!link || !scroller || scroller.scrollHeight <= scroller.clientHeight) return;
      const top = link.offsetTop;
      const bottom = top + link.offsetHeight;
      if (top < scroller.scrollTop + 24 || bottom > scroller.scrollTop + scroller.clientHeight - 24) {
        scroller.scrollTop = Math.max(0, top - scroller.clientHeight / 2);
      }
    };
    measure();
    // Si el índice cambia de ancho, un enlace puede pasar a dos líneas.
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  }, [active, items]);

  return (
    <nav className="page-index" aria-label="En esta página">
      <ul ref={listRef} className="page-index-list">
        {marker ? (
          <li
            className="page-index-marker"
            style={{ transform: `translateY(${marker.top}px)`, height: marker.height }}
            aria-hidden
          />
        ) : null}
        {items.map((item) => (
          <li key={item.url}>
            <a
              href={item.url}
              className="page-index-link"
              data-depth={item.depth}
              data-active={item.url === `#${active}`}
              aria-current={item.url === `#${active}` ? 'location' : undefined}
            >
              {item.title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
