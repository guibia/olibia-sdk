'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { RiCheckLine, RiFileCopyLine } from '@remixicon/react';

export interface ExampleTab {
  label: string;
  caption?: string;
  /** El ejemplo se armó a partir del esquema: el contrato no trae uno. */
  generated?: boolean;
  /** El código ya resaltado al compilar. */
  html: string;
}

interface ExampleTabsProps {
  /** `Pedido` o `Respuesta`. */
  title: string;
  tabs: ExampleTab[];
}

/**
 * Un panel de ejemplo: un rótulo, una pestaña por variante y el botón de
 * copiar. El resaltado ya viene hecho: acá solo se elige qué se ve.
 */
export function ExampleTabs({ title, tabs }: ExampleTabsProps) {
  const [active, setActive] = useState(0);
  const [copied, setCopied] = useState(false);
  const baseId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const current = tabs[active] ?? tabs[0];

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  if (!current) return null;

  const copy = () => {
    // Se copia lo que se ve: el texto del panel, sin el marcado del resaltado.
    navigator.clipboard.writeText(panelRef.current?.textContent ?? '').then(
      () => setCopied(true),
      (error: unknown) => console.error(error),
    );
  };

  return (
    <div className="api-example">
      <div className="api-example-head">
        <span className="api-example-title">{title}</span>
        <div className="api-example-tabs" role="tablist" aria-label={title}>
          {tabs.map((tab, index) => (
            <button
              key={tab.label}
              type="button"
              role="tab"
              id={`${baseId}-tab-${index}`}
              aria-selected={index === active}
              aria-controls={`${baseId}-panel`}
              className="api-example-tab"
              onClick={() => setActive(index)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="code-block-copy"
          onClick={copy}
          aria-label={copied ? 'Ejemplo copiado' : 'Copiar el ejemplo'}
          title={copied ? 'Copiado' : 'Copiar'}
        >
          {copied ? <RiCheckLine size={16} aria-hidden /> : <RiFileCopyLine size={16} aria-hidden />}
        </button>
      </div>
      <div
        ref={panelRef}
        id={`${baseId}-panel`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${active}`}
        className="api-example-code"
        // El HTML lo arma el resaltador al compilar, a partir del contrato.
        dangerouslySetInnerHTML={{ __html: current.html }}
      />
      {current.caption || current.generated ? (
        <p className="api-example-note">
          {[current.caption, current.generated ? 'Ejemplo armado a partir del esquema.' : undefined].filter(Boolean).join(' · ')}
        </p>
      ) : null}
    </div>
  );
}
