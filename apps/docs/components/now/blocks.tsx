import type { ReactNode } from 'react';

/**
 * Las piezas propias de un artículo de «Ahora». Se usan como etiquetas dentro
 * del MDX, junto con las de la documentación (`mdx-components.tsx`).
 */

/**
 * Una nota al margen: un dato o un comentario que acompaña al párrafo que
 * sigue. En pantallas anchas cuelga a la derecha del texto; en las demás va
 * entre los párrafos.
 */
export function Aside({ children }: { children: ReactNode }) {
  return (
    <aside className="now-aside" role="note">
      {children}
    </aside>
  );
}

/** Una frase destacada del artículo, en grande. */
export function PullQuote({ children }: { children: ReactNode }) {
  return <blockquote className="now-quote">{children}</blockquote>;
}
