/**
 * Lo que comparten el panel de Oli (navegador) y su ruta (`/api/oli`):
 * los topes, la forma de los mensajes y lo que viaja por el flujo.
 */

/** Topes del pedido. La ruta los hace cumplir; el panel los respeta antes de enviar. */
export const OLI_LIMITS = {
  /** Lo más largo que puede ser una pregunta. */
  questionChars: 2000,
  /** Lo más largo que puede ser un mensaje anterior (una respuesta de Oli). */
  messageChars: 8000,
  /** Cuántos mensajes de la conversación viajan: los últimos. */
  messages: 12,
  /** El tamaño máximo del cuerpo del pedido. */
  bodyBytes: 128_000,
} as const;

export type OliRole = 'user' | 'assistant';

export interface OliTurn {
  role: OliRole;
  content: string;
}

export interface OliRequest {
  messages: OliTurn[];
  /** La página que la persona tiene abierta (`/sdk/cli`), para preguntas como «explícame esta página». */
  page?: string;
}

/**
 * Por qué no hubo respuesta.
 *
 * - `unavailable`: el sitio no tiene credenciales para la IA.
 * - `rate_limited`: demasiadas preguntas seguidas desde la misma conexión.
 * - `busy`: el servicio de IA está saturado o no respondió.
 * - `refusal`: el modelo no quiso responder esa pregunta.
 * - `invalid`: el pedido no cumple los topes.
 * - `failed`: cualquier otro error.
 */
export type OliErrorCode = 'unavailable' | 'rate_limited' | 'busy' | 'refusal' | 'invalid' | 'failed';

/** Cada línea del flujo de `/api/oli` es uno de estos, en JSON. */
export type OliStreamEvent =
  | { type: 'text'; text: string }
  | { type: 'done'; truncated: boolean }
  | { type: 'error'; code: OliErrorCode };

/** Lo que ve la persona según el error. */
export const OLI_ERROR_COPY: Record<OliErrorCode, string> = {
  unavailable: 'Oli todavía no está conectado en este sitio. Mientras tanto, busca con ⌘K.',
  rate_limited: 'Hiciste muchas preguntas seguidas. Espera un momento y vuelve a intentarlo.',
  busy: 'Oli está con mucha demanda en este momento. Vuelve a intentarlo en unos segundos.',
  refusal: 'Oli no puede responder esa pregunta. Prueba a preguntarlo de otra forma.',
  invalid: 'La pregunta es demasiado larga. Acórtala y vuelve a enviarla.',
  failed: 'Algo salió mal al responder.',
};

/** Las sugerencias del saludo. */
export const OLI_SUGGESTIONS = [
  '¿Cuál es la forma más simple de construir sobre Olibia?',
  '¿Cómo creo mi primera app con el SDK?',
  '¿Cómo me autentico en la API?',
  '¿Cómo conecto el MCP Olibia: Creador de Apps a Claude Code?',
] as const;

/** La sugerencia que aparece cuando hay una página abierta. */
export const OLI_PAGE_SUGGESTION = 'Explícame esta página';

/** Las frases de Oli mientras busca la respuesta; rotan cada 2,6 s. */
export const OLI_THINKING_PHRASES = [
  'Buscando en la documentación…',
  'Leyendo las guías…',
  'Revisando la referencia…',
  'Armando la respuesta…',
] as const;
