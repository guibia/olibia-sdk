'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { OLI_LIMITS, type OliErrorCode, type OliRequest, type OliRole, type OliStreamEvent, type OliTurn } from '@/lib/oli';

export type OliMessageState = 'done' | 'thinking' | 'streaming' | 'stopped' | 'error';

export interface OliMessage {
  id: string;
  role: OliRole;
  text: string;
  state: OliMessageState;
  error?: OliErrorCode;
  /** La respuesta llegó al tope de largo y quedó cortada. */
  truncated?: boolean;
}

/** La conversación sobrevive a una recarga mientras la pestaña siga abierta. */
const STORAGE_KEY = 'olibia-docs-oli';

/** Cuántos pares pregunta y respuesta anteriores viajan con cada pregunta. */
const MAX_PAIRS = Math.floor((OLI_LIMITS.messages - 1) / 2);

function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

function restore(): OliMessage[] {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is OliMessage =>
        typeof item === 'object' &&
        item !== null &&
        (item.role === 'user' || item.role === 'assistant') &&
        typeof item.text === 'string' &&
        typeof item.id === 'string',
    );
  } catch {
    return [];
  }
}

function persist(messages: OliMessage[]): void {
  try {
    if (messages.length === 0) sessionStorage.removeItem(STORAGE_KEY);
    else sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
  } catch {
    // Sin almacenamiento, la conversación dura lo que la visita.
  }
}

/**
 * Lo que viaja a la ruta: los pares pregunta y respuesta que salieron bien,
 * los más recientes, y la pregunta nueva al final. Una pregunta que quedó sin
 * respuesta no viaja: rompería la alternancia de turnos.
 */
function toTurns(history: OliMessage[], question: string): OliTurn[] {
  const pairs: OliTurn[][] = [];
  history.forEach((message, index) => {
    const answer = history[index + 1];
    if (message.role !== 'user' || answer?.role !== 'assistant') return;
    if (answer.text.trim() === '' || (answer.state !== 'done' && answer.state !== 'stopped')) return;
    pairs.push([
      { role: 'user', content: message.text.slice(0, OLI_LIMITS.messageChars) },
      { role: 'assistant', content: answer.text.slice(0, OLI_LIMITS.messageChars) },
    ]);
  });
  return [...pairs.slice(-MAX_PAIRS).flat(), { role: 'user', content: question }];
}

async function readErrorCode(response: Response): Promise<OliErrorCode> {
  try {
    const body = (await response.json()) as { error?: OliErrorCode };
    if (body.error) return body.error;
  } catch {
    // Sin cuerpo legible: se decide por el estado.
  }
  if (response.status === 429) return 'rate_limited';
  if (response.status === 503) return 'unavailable';
  return 'failed';
}

/**
 * La conversación con Oli: enviar, detener, reintentar y empezar de nuevo.
 * El texto que llega se junta y se pinta una vez por cuadro, para no volver a
 * armar el Markdown con cada palabra.
 */
export function useOliChat(page: string | undefined) {
  const [messages, setMessages] = useState<OliMessage[]>(restore);
  const messagesRef = useRef(messages);
  const controllerRef = useRef<AbortController | null>(null);

  const busy = messages.some((message) => message.state === 'thinking' || message.state === 'streaming');

  useEffect(() => {
    messagesRef.current = messages;
    if (!busy) persist(messages);
  }, [messages, busy]);

  // Si el panel se desmonta con una respuesta en curso, se corta.
  useEffect(() => () => controllerRef.current?.abort(), []);

  const update = useCallback((id: string, patch: (message: OliMessage) => Partial<OliMessage>) => {
    setMessages((current) => current.map((message) => (message.id === id ? { ...message, ...patch(message) } : message)));
  }, []);

  const run = useCallback(
    async (history: OliMessage[], question: OliMessage) => {
      const answerId = newId();
      setMessages([...history, question, { id: answerId, role: 'assistant', text: '', state: 'thinking' }]);

      const controller = new AbortController();
      controllerRef.current = controller;
      const request: OliRequest = { messages: toTurns(history, question.text), ...(page ? { page } : {}) };

      let pending = '';
      let frame = 0;
      const flush = () => {
        frame = 0;
        if (!pending) return;
        const chunk = pending;
        pending = '';
        update(answerId, (message) => ({ text: message.text + chunk, state: 'streaming' }));
      };

      try {
        const response = await fetch('/api/oli', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(request),
          signal: controller.signal,
        });
        if (!response.ok || !response.body) {
          const code = await readErrorCode(response);
          update(answerId, () => ({ state: 'error', error: code }));
          return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let ending: Partial<OliMessage> | undefined;

        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let newline = buffer.indexOf('\n');
          while (newline !== -1) {
            const line = buffer.slice(0, newline).trim();
            buffer = buffer.slice(newline + 1);
            newline = buffer.indexOf('\n');
            if (!line) continue;
            const event = JSON.parse(line) as OliStreamEvent;
            if (event.type === 'text') {
              pending += event.text;
              frame ||= requestAnimationFrame(flush);
            } else if (event.type === 'done') {
              ending = { state: 'done', truncated: event.truncated };
            } else {
              ending = { state: 'error', error: event.code };
            }
          }
        }

        cancelAnimationFrame(frame);
        flush();
        update(answerId, (message) =>
          ending ?? (message.text ? { state: 'stopped' } : { state: 'error', error: 'failed' }),
        );
      } catch {
        cancelAnimationFrame(frame);
        flush();
        // Detenida, o cortada a mitad de camino: lo que llegó se conserva.
        update(answerId, (message) =>
          controller.signal.aborted || message.text ? { state: 'stopped' } : { state: 'error', error: 'failed' },
        );
      } finally {
        if (controllerRef.current === controller) controllerRef.current = null;
      }
    },
    [page, update],
  );

  const send = useCallback(
    (text: string) => {
      const trimmed = text.trim().slice(0, OLI_LIMITS.questionChars);
      if (!trimmed || controllerRef.current) return;
      run(messagesRef.current, { id: newId(), role: 'user', text: trimmed, state: 'done' });
    },
    [run],
  );

  /** Vuelve a preguntar lo que quedó sin respuesta. */
  const retry = useCallback(
    (answerId: string) => {
      if (controllerRef.current) return;
      const current = messagesRef.current;
      const index = current.findIndex((message) => message.id === answerId);
      const question = current[index - 1];
      if (index < 1 || question?.role !== 'user') return;
      run(current.slice(0, index - 1), question);
    },
    [run],
  );

  const stop = useCallback(() => controllerRef.current?.abort(), []);

  const reset = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setMessages([]);
  }, []);

  return { messages, busy, send, retry, stop, reset };
}
