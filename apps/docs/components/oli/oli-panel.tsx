'use client';

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { RiArrowUpLine, RiChatNewLine, RiCloseLine, RiErrorWarningFill, RiStopFill } from '@remixicon/react';
import { OliMarkdown } from '@/components/oli/oli-markdown';
import { OliThinking } from '@/components/oli/oli-thinking';
import { useOliChat, type OliMessage } from '@/components/oli/use-oli-chat';
import { OLI_ERROR_COPY, OLI_LIMITS, OLI_PAGE_SUGGESTION, OLI_SUGGESTIONS } from '@/lib/oli';

export interface OliQuestion {
  text: string;
  /** Cambia en cada pedido: la misma pregunta dos veces se envía dos veces. */
  id: number;
}

interface OliPanelProps {
  open: boolean;
  onClose: () => void;
  /** La página abierta, si es una página del menú. */
  page: string | undefined;
  /** Una pregunta que llega desde afuera del panel. */
  question: OliQuestion | null;
}

/** El saludo cuando todavía no hay conversación: Oli, la bajada y las sugerencias. */
function Welcome({ page, onPick }: { page: string | undefined; onPick: (text: string) => void }) {
  const suggestions = page ? [OLI_PAGE_SUGGESTION, ...OLI_SUGGESTIONS] : [...OLI_SUGGESTIONS];
  return (
    <div className="oli-welcome">
      <span className="oli-hello" aria-hidden>
        <img className="oli-hello-light" src="/oli/hello-run-320.webp" width={160} height={111} alt="" />
        <img className="oli-hello-dark" src="/oli/hello-run-dark-320.webp" width={160} height={112} alt="" />
      </span>
      <div className="oli-welcome-text">
        <h2 className="oli-welcome-title">Hola, soy Oli</h2>
        <p className="oli-welcome-sub">
          Respondo con lo que dice la documentación para desarrolladores: el SDK, la API, los MCP y las formas de
          construir sin código.
        </p>
      </div>
      <div className="oli-chips">
        {suggestions.map((text) => (
          <button key={text} type="button" className="oli-chip" onClick={() => onPick(text)} title={text}>
            <span>{text}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Message({
  message,
  onRetry,
  onNavigate,
}: {
  message: OliMessage;
  onRetry: (id: string) => void;
  onNavigate: () => void;
}) {
  if (message.role === 'user') {
    return (
      <li className="oli-msg" data-role="user">
        <div className="oli-bubble">{message.text}</div>
      </li>
    );
  }

  const canRetry = message.error !== 'unavailable' && message.error !== 'invalid';

  return (
    <li className="oli-msg" data-role="assistant">
      <div className="oli-answer">
        {message.state === 'thinking' ? (
          <OliThinking />
        ) : message.state === 'error' ? (
          <div className="oli-error">
            <p className="oli-error-text">
              <RiErrorWarningFill size={16} aria-hidden />
              <span>{OLI_ERROR_COPY[message.error ?? 'failed']}</span>
            </p>
            {canRetry ? (
              <button type="button" className="oli-retry" onClick={() => onRetry(message.id)}>
                Reintentar
              </button>
            ) : null}
          </div>
        ) : (
          <>
            <OliMarkdown text={message.text} onNavigate={onNavigate} />
            {message.state === 'stopped' ? <span className="oli-note">Detenido</span> : null}
            {message.truncated ? <span className="oli-note">La respuesta quedó cortada por su largo.</span> : null}
          </>
        )}
      </div>
    </li>
  );
}

/**
 * El panel de Oli, a la derecha. Queda montado al cerrarlo, así la
 * conversación sigue ahí al volver a abrirlo y al cambiar de página.
 */
export function OliPanel({ open, onClose, page, question }: OliPanelProps) {
  const { messages, busy, send, retry, stop, reset } = useOliChat(page);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);

  // Una pregunta que llega desde afuera se envía una sola vez.
  const handledRef = useRef<number | null>(null);
  useEffect(() => {
    if (!question || handledRef.current === question.id) return;
    handledRef.current = question.id;
    stickRef.current = true;
    send(question.text);
  }, [question, send]);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      // Con el buscador abierto, Escape es suyo.
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog[open]')) return;
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  // Sigue el final de la respuesta mientras la persona no haya subido a leer.
  useEffect(() => {
    const scroller = scrollRef.current;
    if (scroller && stickRef.current) scroller.scrollTop = scroller.scrollHeight;
  }, [messages]);

  const onScroll = () => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    stickRef.current = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 48;
  };

  const submit = (text: string) => {
    if (!text.trim() || busy) return;
    stickRef.current = true;
    send(text);
    setDraft('');
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit(draft);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit(draft);
    }
  };

  // En celular el panel tapa la página: al seguir un enlace, se cierra.
  const onNavigate = () => {
    if (window.matchMedia('(max-width: 639px)').matches) onClose();
  };

  return (
    <aside
      className="oli-panel"
      data-open={open}
      aria-label="Oli, asistente de la documentación"
      aria-hidden={!open}
      inert={!open}
    >
      <header className="oli-head">
        <img className="oli-head-avatar" src="/oli/avatar-64.webp" width={24} height={24} alt="" />
        <div className="oli-head-text">
          <span className="oli-head-title">Oli</span>
          <span className="oli-head-sub">Asistente de la documentación</span>
        </div>
        <div className="oli-head-actions">
          {messages.length > 0 ? (
            <button
              type="button"
              className="icon-button"
              onClick={() => {
                reset();
                inputRef.current?.focus();
              }}
              aria-label="Nueva conversación"
              title="Nueva conversación"
            >
              <RiChatNewLine size={16} aria-hidden />
            </button>
          ) : null}
          <button type="button" className="icon-button" onClick={onClose} aria-label="Cerrar a Oli" title="Cerrar">
            <RiCloseLine size={16} aria-hidden />
          </button>
        </div>
      </header>

      <div ref={scrollRef} className="oli-scroll" onScroll={onScroll}>
        {messages.length === 0 ? (
          <Welcome page={page} onPick={submit} />
        ) : (
          <ol className="oli-thread" aria-label="Conversación con Oli">
            {messages.map((message) => (
              <Message key={message.id} message={message} onRetry={retry} onNavigate={onNavigate} />
            ))}
          </ol>
        )}
      </div>

      <form className="oli-composer" onSubmit={onSubmit}>
        <div className="oli-composer-box">
          <textarea
            ref={inputRef}
            className="oli-input"
            rows={1}
            value={draft}
            maxLength={OLI_LIMITS.questionChars}
            placeholder="Pregúntale a Oli…"
            aria-label="Tu pregunta para Oli"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
          />
          <div className="oli-composer-actions">
            {busy ? (
              <button type="button" className="oli-stop" onClick={stop} aria-label="Detener la respuesta">
                <RiStopFill size={14} aria-hidden />
              </button>
            ) : (
              <button type="submit" className="oli-send" disabled={!draft.trim()} aria-label="Enviar">
                <RiArrowUpLine size={16} aria-hidden />
              </button>
            )}
          </div>
        </div>
      </form>
    </aside>
  );
}
