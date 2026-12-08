// Limpia los textos del contrato antes de publicarlos. El contrato lo escriben
// equipos internos y sus descripciones nombran tickets, épicas, documentos y
// equipos. Nada de eso va a la copia pública (`scripts/sync-openapi.mjs`): se
// quita la frase que lo trae y se lleva la cuenta, para poder revisar qué se
// perdió. El sitio de documentación arma su referencia con estas mismas reglas.

// `\b` no reconoce una letra con tilde como parte de una palabra: «épica» se
// delimita a mano.
const EPIC = String.raw`(?<![\p{L}\p{N}])épicas?(?![\p{L}\p{N}])`;

/** Paréntesis que solo existen para citar algo interno: se quitan sin tocar la frase. */
const INTERNAL_PARENS = new RegExp(String.raw`\s*\((?:[^()]*?(?:\bBE-[A-Z]+-\d+|${EPIC}\s+\d|\bdocumento\s+6\d)[^()]*)\)`, 'giu');

/** Giros que se pueden decir de otra forma sin perder la frase. */
const REWRITES = [
  [/\bque el front pinta\b/gu, 'que Olibia pinta'],
  // «Épica 64: el alcance del token...» queda como «El alcance del token...».
  [/(?:^|(?<=[.!?]\s))Épicas?\s+\d+(?:\s*(?:,|y)\s*\d+)*:\s*(\p{L})/gu, (_match, letter) => letter.toUpperCase()],
];

/** Una frase con cualquiera de estos rasgos no se publica. */
const DROP_RULES = [
  [/\bBE-[A-Z]+-\d+|\bTickets?\b/u, 'ticket'],
  [new RegExp(EPIC, 'iu'), 'épica'],
  [/\bdocumento\s+6\d\b/iu, 'documento interno'],
  [/(?:^|[\s`(«])(?:docs|src)\/[\w./-]+/u, 'ruta interna'],
  [
    /\b(?:lo|la|los|las)\s+fijan?\s+backend\b|\bbackend\s+(?:tiene|lo|la|los|las|fija|define|decide)\b|\b(?:cuando|si)\s+backend\b|\bequipo de (?:front|backend)\b|\bel front\b/iu,
    'equipo interno',
  ],
  [
    /\beste borrador\b|\bpor confirmar\b|\bpor (?:definir|fijar)\b|\bDecisión abierta\b|\b(?:Forma|Key) propuesta\b|\b(?:es|son) (?:una|la) propuesta\b|\bla propuesta (?:de este|para)\b/iu,
    'nota de borrador',
  ],
  // Notas sobre cómo está hecho hoy por dentro o sobre una mudanza en curso.
  [/\bde hoy\b|(?<!guía de )\bmigración\b|\bpinta la pantalla\b/iu, 'nota de migración'],
];

/** Parte un texto en frases sin cortar dentro de un tramo de código. */
export function splitSentences(text) {
  const codes = [];
  const masked = text.replace(/`[^`]*`/gu, (match) => {
    codes.push(match);
    return `\u0001${codes.length - 1}\u0002`;
  });
  return masked
    .split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡«"(\u0001*])/u)
    .map((part) => part.replace(/\u0001(\d+)\u0002/gu, (_match, index) => codes[Number(index)]));
}

/** Un código de ticket, en cualquier parte de un texto: `BE-API-021`, `BE-FN-002`, `ACQ-2647`. */
export const TICKET_CODE = /\b(?:[A-Z]{2,5}-[A-Z]{2,6}-\d{1,5}|ACQ-\d{2,6})\b/u;

/** Una línea de lista, de tabla, de cita o un título: su marca se conserva al limpiar el texto. */
const LINE_MARKER = /^(\s*(?:[-*+]\s+|\d+[.)]\s+|>\s?|#{1,6}\s+|\|\s?)?)([\s\S]*)$/u;
const STRUCTURED_LINE = /^\s*(?:[-*+]\s|\d+[.)]\s|>|#{1,6}\s|\|)/u;

/**
 * Crea un limpiador que recuerda lo que quitó.
 *
 * - `clean(text, where)` devuelve el texto publicable en una sola línea
 *   (puede quedar vacío).
 * - `cleanMarkdown(text, where)` hace lo mismo sin deshacer los párrafos, las
 *   listas, las tablas ni los bloques de código de un texto en Markdown. Un
 *   texto que no trae nada interno vuelve tal cual, byte por byte.
 */
export function createSanitizer() {
  const dropped = [];

  /** Limpia un tramo de una sola línea. `record` lleva la cuenta de lo que se quita. */
  function cleanLine(text, where, record) {
    let value = text.replace(/\s+/gu, ' ').trim().replace(INTERNAL_PARENS, '');
    for (const [pattern, replacement] of REWRITES) value = value.replace(pattern, replacement);

    const kept = [];
    for (const sentence of splitSentences(value)) {
      const rule = DROP_RULES.find(([pattern]) => pattern.test(sentence));
      if (rule) record.push({ where, reason: rule[1], sentence });
      else kept.push(sentence);
    }
    return kept.join(' ').replace(/\s+([.,;:])/gu, '$1').trim();
  }

  function clean(text, where = '') {
    if (typeof text !== 'string' || text.trim() === '') return '';
    return cleanLine(text, where, dropped);
  }

  /** Si un texto trae algo que no se publica: una frase interna, un paréntesis o un giro. */
  function isInternal(text) {
    const flat = text.replace(/\s+/gu, ' ').trim();
    const probe = [];
    return cleanLine(flat, '', probe) !== flat.replace(/\s+([.,;:])/gu, '$1') || probe.length > 0;
  }

  function cleanMarkdown(text, where = '') {
    if (typeof text !== 'string' || text.trim() === '' || !isInternal(text)) return text;

    const blocks = text.replace(/\s+$/u, '').split(/\n{2,}/u);
    const kept = [];
    let insideFence = false;
    for (const block of blocks) {
      const fences = (block.match(/^\s*```/gmu) ?? []).length;
      if (insideFence || fences > 0) {
        // Un bloque de código pasa intacto, aunque lo corten líneas en blanco.
        kept.push(block);
        if (fences % 2 === 1) insideFence = !insideFence;
        continue;
      }
      const lines = block.split('\n');
      if (lines.some((line) => STRUCTURED_LINE.test(line))) {
        const cleaned = [];
        for (const line of lines) {
          const [, marker = '', content = ''] = LINE_MARKER.exec(line) ?? [];
          if (content.trim() === '' || !isInternal(content)) cleaned.push(line);
          else {
            const next = cleanLine(content, where, dropped);
            if (next !== '') cleaned.push(`${marker}${next}`);
          }
        }
        if (cleaned.length > 0) kept.push(cleaned.join('\n'));
      } else if (!isInternal(block)) kept.push(block);
      else {
        const next = cleanLine(block, where, dropped);
        if (next !== '') kept.push(next);
      }
    }
    const result = kept.join('\n\n');
    return result === '' ? '' : `${result}${/\n$/u.test(text) ? '\n' : ''}`;
  }

  return { clean, cleanMarkdown, dropped };
}

/** La primera frase de un texto ya limpio. */
export function firstSentence(text) {
  return splitSentences(text)[0] ?? '';
}
