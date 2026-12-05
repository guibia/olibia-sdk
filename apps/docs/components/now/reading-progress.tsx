'use client';

import { useEffect, useRef } from 'react';

/**
 * El avance de la lectura: una línea del color del texto, bajo la barra
 * superior, que crece mientras se baja por el artículo. `target` es el
 * id del artículo que mide.
 */
export function ReadingProgress({ target }: { target: string }) {
  const barRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const article = document.getElementById(target);
    const bar = barRef.current;
    if (!article || !bar) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const rect = article.getBoundingClientRect();
      // Se completa cuando el final del artículo llega al final de la ventana.
      const total = Math.max(1, rect.height - window.innerHeight);
      const done = Math.min(1, Math.max(0, -rect.top / total));
      bar.style.transform = `scaleX(${done.toFixed(4)})`;
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [target]);

  return (
    <div className="now-progress" aria-hidden>
      <span ref={barRef} />
    </div>
  );
}
