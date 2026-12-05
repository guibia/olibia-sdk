'use client';

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import {
  RiArrowDownSLine,
  RiCheckLine,
  RiClaudeLine,
  RiFileCopyLine,
  RiMarkdownLine,
} from '@remixicon/react';

interface CopyPageProps {
  /** La ruta de la página (`/sdk/cli`). Su Markdown vive en la misma ruta con `.md`. */
  pathname: string;
}

/** Deja el Markdown de la página en el portapapeles. */
async function copyMarkdown(markdownUrl: string): Promise<void> {
  const text = fetch(markdownUrl).then((response) => {
    if (!response.ok) throw new Error(`No se pudo leer ${markdownUrl}`);
    return response.text();
  });
  // Safari solo deja escribir en el portapapeles dentro del clic: se le pasa
  // la promesa en vez de esperar la descarga.
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    const blob = text.then((value) => new Blob([value], { type: 'text/plain' }));
    await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]);
    return;
  }
  await navigator.clipboard.writeText(await text);
}

/**
 * Botón partido «Copiar página»: el segmento principal copia la página como
 * Markdown; la flecha abre el menú con las otras formas de llevársela.
 */
export function CopyPage({ pathname }: CopyPageProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const markdownUrl = `${pathname}.md`;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      toggleRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = () => {
    setOpen(false);
    copyMarkdown(markdownUrl).then(
      () => setCopied(true),
      (error: unknown) => console.error(error),
    );
  };

  const openInClaude = () => {
    setOpen(false);
    const prompt = `Lee ${window.location.origin}${markdownUrl} para que pueda hacerte preguntas sobre esa página.`;
    window.open(`https://claude.ai/new?q=${encodeURIComponent(prompt)}`, '_blank', 'noopener,noreferrer');
  };

  // Con las flechas se recorre el menú, como en cualquier menú del sistema.
  const onMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    const index = items.indexOf(document.activeElement as HTMLElement);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    items[(index + step + items.length) % items.length]?.focus();
  };

  return (
    <div ref={rootRef} className="split">
      <button type="button" className="split-main" onClick={copy}>
        {copied ? <RiCheckLine size={18} aria-hidden /> : <RiFileCopyLine size={18} aria-hidden />}
        <span aria-live="polite">{copied ? 'Copiada' : 'Copiar página'}</span>
      </button>
      <button
        ref={toggleRef}
        type="button"
        className="split-toggle"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Más formas de copiar la página"
        onClick={() => setOpen((value) => !value)}
      >
        <RiArrowDownSLine size={20} aria-hidden />
      </button>
      {open ? (
        <div className="menu" role="menu" aria-label="Copiar página" onKeyDown={onMenuKeyDown}>
          <button type="button" role="menuitem" className="menu-item" onClick={copy} autoFocus>
            <RiFileCopyLine size={16} aria-hidden />
            Copiar como Markdown
          </button>
          <a
            role="menuitem"
            className="menu-item"
            href={markdownUrl}
            target="_blank"
            rel="noreferrer"
            onClick={() => setOpen(false)}
          >
            <RiMarkdownLine size={16} aria-hidden />
            Ver como Markdown
          </a>
          <button type="button" role="menuitem" className="menu-item" onClick={openInClaude}>
            <RiClaudeLine size={16} aria-hidden />
            Abrir en Claude
          </button>
        </div>
      ) : null}
    </div>
  );
}
