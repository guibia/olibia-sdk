'use client';

import dynamic from 'next/dynamic';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import type { OliQuestion } from '@/components/oli/oli-panel';

// El panel trae el Markdown y la conversación: se descarga la primera vez que se abre.
const OliPanel = dynamic(() => import('@/components/oli/oli-panel').then((mod) => mod.OliPanel), { ssr: false });

interface OliContextValue {
  /** Abre el panel. Con `question`, además la envía. */
  open: (question?: string) => void;
  close: () => void;
  isOpen: boolean;
}

const OliContext = createContext<OliContextValue | null>(null);

export function useOli(): OliContextValue {
  const value = useContext(OliContext);
  if (!value) throw new Error('useOli va dentro de <OliProvider>.');
  return value;
}

/**
 * Oli en todo el sitio: el botón flotante abajo a la derecha y el panel que
 * abre. Cualquier parte del sitio lo abre con `useOli().open()`.
 */
export function OliProvider({ page, children }: { page: string | undefined; children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  // El panel se monta al primer uso y queda montado: la conversación sigue ahí.
  const [loaded, setLoaded] = useState(false);
  const [question, setQuestion] = useState<OliQuestion | null>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);

  const open = useCallback((text?: string) => {
    setLoaded(true);
    setIsOpen(true);
    if (text) setQuestion({ text, id: Date.now() });
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
    // El foco vuelve al botón que abre a Oli, que reaparece al cerrar.
    requestAnimationFrame(() => launcherRef.current?.focus());
  }, []);

  const value = useMemo(() => ({ open, close, isOpen }), [open, close, isOpen]);

  return (
    <OliContext.Provider value={value}>
      {children}
      <button
        ref={launcherRef}
        type="button"
        className="oli-launcher"
        data-hidden={isOpen}
        aria-hidden={isOpen}
        tabIndex={isOpen ? -1 : 0}
        onClick={() => open()}
        aria-label="Pregúntale a Oli"
      >
        <img className="oli-launcher-avatar" src="/oli/avatar-64.webp" width={28} height={28} alt="" />
        <span className="oli-launcher-label">Pregúntale a Oli</span>
      </button>
      {loaded ? <OliPanel open={isOpen} onClose={close} page={page} question={question} /> : null}
    </OliContext.Provider>
  );
}
