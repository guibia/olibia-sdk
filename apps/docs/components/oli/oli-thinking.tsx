'use client';

import { useEffect, useState } from 'react';
import { OLI_THINKING_PHRASES } from '@/lib/oli';

const ROTATE_MS = 2600;

/**
 * Oli buscando la respuesta: camina con sus binoculares junto a una frase que
 * cambia cada 2,6 s. Con «Reducir movimiento», Oli queda quieto y la frase,
 * fija (la regla global apaga las animaciones).
 */
export function OliThinking() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setIndex((value) => (value + 1) % OLI_THINKING_PHRASES.length), ROTATE_MS);
    return () => window.clearInterval(timer);
  }, []);

  const phrase = OLI_THINKING_PHRASES[index]!;

  return (
    <div className="oli-thinking" role="status" aria-live="polite">
      <span className="oli-thinking-sprite" aria-hidden />
      <span key={phrase} className="oli-thinking-text">
        {phrase}
      </span>
    </div>
  );
}
