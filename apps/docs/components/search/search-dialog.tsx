'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { RiCloseLine, RiFileTextLine, RiHashtag, RiSearchLine, RiText } from '@remixicon/react';
import { useHighlightQuery, useStaticSearch, type SearchResultRecord } from 'fumadocs-core/search/client';
import { Icon } from '@/components/icons';
import { Kbd } from '@/components/mdx/blocks';
import { findNavEntry, navEntries } from '@/lib/navigation';

interface SearchDialogProps {
  open: boolean;
  /** Cambia cada vez que se pide abrir el buscador. */
  request: number;
  onClose: () => void;
}

interface HastNode {
  type: string;
  value?: string;
  children?: HastNode[];
}

/** El texto de un resultado, sin las marcas de formato. */
function textOf(node: HastNode): string {
  if (node.type === 'text') return node.value ?? '';
  return (node.children ?? []).map(textOf).join('');
}

/** Lo que se ofrece antes de escribir: por dónde suele empezar la gente. */
const SUGGESTED = ['start-guide', 'no-code/custom-actions', 'no-code/relation-tables', 'no-code/webviews', 'no-code/apps-with-oli']
  .map((slug) => navEntries.find((entry) => entry.slug === slug))
  .filter((entry) => entry !== undefined);

/**
 * El buscador: un diálogo que busca en el contenido con el índice estático
 * de `/api/search`. El índice se descarga una vez, la primera vez que se busca.
 */
export function SearchDialog({ open, request, onClose }: SearchDialogProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState(0);
  const { search, onSearchChange, data, isLoading, error } = useStaticSearch({ from: '/api/search' });
  // Se resaltan las palabras de tres letras o más: «de» o «la» marcarían media lista.
  const highlightRef = useHighlightQuery(
    (data?.query ?? '')
      .split(/\s+/)
      .filter((word) => word.length > 2)
      .join(' '),
  );

  // Las filas de una tabla llegan agrupadas: acá se aplanan a una sola lista.
  const results = useMemo<SearchResultRecord[]>(
    () => (data?.items ?? []).flatMap((item) => (item.type === 'table' ? item.rows : [item])),
    [data],
  );
  const hasQuery = search.trim().length > 0;
  const options = hasQuery
    ? results.map((result) => ({ key: result.id, url: result.url }))
    : SUGGESTED.map((entry) => ({ key: entry.slug, url: entry.href }));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      // Si se vuelve a abrir mientras salía, la salida se corta y queda abierto.
      delete dialog.dataset.closing;
      if (!dialog.open) dialog.showModal();
      inputRef.current?.select();
      return;
    }
    if (!dialog.open) return;
    // Primero la animación de salida (`data-closing` en el CSS) y después el
    // cierre. Con movimiento reducido no hay animación y cierra enseguida.
    let cancelled = false;
    dialog.dataset.closing = '';
    Promise.all(dialog.getAnimations().map((animation) => animation.finished))
      .then(() => {
        if (cancelled) return;
        dialog.close();
        delete dialog.dataset.closing;
      })
      // Una animación cortada (se volvió a abrir) rechaza su promesa: no es un error.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open, request]);

  // Al cambiar los resultados, la selección vuelve al primero.
  const resultsKey = hasQuery ? (data?.query ?? '') : '';
  const [lastKey, setLastKey] = useState(resultsKey);
  if (lastKey !== resultsKey) {
    setLastKey(resultsKey);
    setSelected(0);
  }

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  const go = (url: string) => {
    onClose();
    router.push(url);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDialogElement>) => {
    // Escape cierra con la animación: el cierre nativo del diálogo es de golpe.
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (options.length === 0) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setSelected((value) => (value + step + options.length) % options.length);
    }
    // Enter abre lo seleccionado solo desde el campo: en un botón hace lo suyo.
    if (event.key === 'Enter' && event.target === inputRef.current) {
      const option = options[selected];
      if (!option) return;
      event.preventDefault();
      go(option.url);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="search-dialog"
      aria-label="Buscar en la documentación"
      // El aviso de cierre llega un instante después de cerrar. Si para entonces
      // ya se volvió a abrir, es un aviso viejo y no cuenta.
      onClose={(event) => {
        if (!event.currentTarget.open) onClose();
      }}
      // Otros pedidos de cierre (el botón atrás en Android) también animan. Si
      // el navegador no deja frenarlo, cierra solo y `onClose` lo registra.
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={onKeyDown}
      // Un clic en el fondo (el propio `<dialog>`, fuera de la caja) lo cierra.
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="search-field">
        <RiSearchLine size={16} aria-hidden />
        <input
          ref={inputRef}
          className="search-input"
          type="text"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Buscar en la documentación"
          aria-label="Buscar"
          aria-controls="search-results"
          autoComplete="off"
          spellCheck={false}
        />
        <button type="button" className="code-block-copy" onClick={onClose} aria-label="Cerrar el buscador">
          <RiCloseLine size={16} aria-hidden />
        </button>
      </div>

      <div ref={listRef} id="search-results" className="search-results" role="listbox" aria-label="Resultados">
        {!hasQuery ? (
          <>
            <div className="search-group-label">Sugerencias</div>
            {SUGGESTED.map((entry, index) => (
              <button
                key={entry.slug}
                type="button"
                role="option"
                className="search-result"
                data-type="page"
                aria-selected={index === selected}
                onMouseMove={() => setSelected(index)}
                onClick={() => go(entry.href)}
              >
                <Icon name={entry.icon} />
                <span className="search-result-text">{entry.title}</span>
                <span className="search-result-crumb">{entry.group}</span>
              </button>
            ))}
          </>
        ) : error ? (
          <p className="search-empty">No se pudo cargar el buscador. Vuelve a intentarlo en un momento.</p>
        ) : results.length === 0 ? (
          <p className="search-empty">{isLoading ? 'Buscando' : `Sin resultados para «${search.trim()}».`}</p>
        ) : (
          <div ref={highlightRef} key={data?.query}>
            {results.map((result, index) => (
              <button
                key={result.id}
                type="button"
                role="option"
                className="search-result"
                data-type={result.type}
                aria-selected={index === selected}
                onMouseMove={() => setSelected(index)}
                onClick={() => go(result.url)}
              >
                {result.type === 'page' ? (
                  <RiFileTextLine size={16} aria-hidden />
                ) : result.type === 'heading' ? (
                  <RiHashtag size={14} aria-hidden />
                ) : (
                  <RiText size={14} aria-hidden />
                )}
                <span className="search-result-text">{textOf(result.hastContent as HastNode)}</span>
                {result.type === 'page' ? (
                  <span className="search-result-crumb" data-highlight-ignore>
                    {findNavEntry(result.url)?.group}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="search-foot">
        <span>
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd>
          Moverte
        </span>
        <span>
          <Kbd>Enter</Kbd>
          Abrir
        </span>
        <span>
          <Kbd>Esc</Kbd>
          Cerrar
        </span>
      </div>
    </dialog>
  );
}
