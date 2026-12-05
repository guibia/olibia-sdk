// Limpia los textos del contrato de la API antes de guardarlos en los datos
// del MCP Olibia: Creador de Apps. El contrato lo escriben equipos internos
// y sus descripciones nombran tickets, épicas, documentos y equipos: nada de
// eso llega a un agente. Son las mismas reglas con las que el sitio de
// documentación arma la referencia (`apps/docs/scripts/gen-api/sanitize.mjs`).

// `\b` no reconoce una letra con tilde como parte de una palabra: «épica» se
// delimita a mano.
const EPIC = String.raw`(?<![\p{L}\p{N}])épicas?(?![\p{L}\p{N}])`;

/** Paréntesis que solo existen para citar algo interno: se quitan sin tocar la frase. */
const INTERNAL_PARENS = new RegExp(
  String.raw`\s*\((?:[^()]*?(?:\bBE-[A-Z]+-\d+|\bACQ-\d+|${EPIC}\s+\d|\bdocumento\s+6\d)[^()]*)\)`,
  'giu'
);

/** Giros que se pueden decir de otra forma sin perder la frase. */
const REWRITES = [
  [/\bque el front pinta\b/gu, 'que Olibia pinta'],
  // «Épica 64: el alcance del token...» queda como «El alcance del token...».
  [/(?:^|(?<=[.!?]\s))Épicas?\s+\d+(?:\s*(?:,|y)\s*\d+)*:\s*(\p{L})/gu, (_match, letter) => letter.toUpperCase()]
];

/** Una frase con cualquiera de estos rasgos no se guarda. */
const DROP_RULES = [
  [/\bBE-[A-Z]+-\d+|\bACQ-\d+|\bTickets?\b/u, 'ticket'],
  [new RegExp(EPIC, 'iu'), 'épica'],
  [/\bdocumento\s+6\d\b/iu, 'documento interno'],
  [/(?:^|[\s`(«])(?:docs|src)\/[\w./-]+/u, 'ruta interna'],
  [
    /\b(?:lo|la|los|las)\s+fijan?\s+backend\b|\bbackend\s+(?:tiene|lo|la|los|las|fija|define|decide)\b|\b(?:cuando|si)\s+backend\b|\bequipo de (?:front|backend)\b|\bel front\b/iu,
    'equipo interno'
  ],
  [
    /\beste borrador\b|\bpor confirmar\b|\bpor (?:definir|fijar)\b|\bDecisión abierta\b|\b(?:Forma|Key) propuesta\b|\b(?:es|son) (?:una|la) propuesta\b|\bla propuesta (?:de este|para)\b/iu,
    'nota de borrador'
  ],
  // Notas sobre cómo está hecho hoy por dentro o sobre una mudanza en curso.
  [/\bde hoy\b|\bmigración\b|\bpinta la pantalla\b/iu, 'nota de migración']
];

/** Lo que nunca puede quedar en los datos, venga de donde venga. */
const FORBIDDEN = [
  [/\bBE-[A-Z]+-\d+/u, 'un código de ticket'],
  [/\bACQ-\d+/u, 'un código de ticket'],
  [/x-ticket|x-internal-notes/u, 'una clave interna del contrato'],
  [/docs\/(?:backend-tasks|app-studio)\//u, 'una ruta interna']
];

/** Parte un texto en frases sin cortar dentro de un tramo de código. */
export const splitSentences = text => {
  const codes = [];
  const masked = text.replace(/`[^`]*`/gu, match => {
    codes.push(match);
    return `\u0001${codes.length - 1}\u0002`;
  });
  return masked
    .split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡«"(\u0001*])/u)
    .map(part => part.replace(/\u0001(\d+)\u0002/gu, (_match, index) => codes[Number(index)]));
};

/**
 * Crea un limpiador que recuerda lo que quitó. `clean(text, where)` devuelve
 * el texto que se puede guardar (puede quedar vacío).
 */
export const createSanitizer = () => {
  const dropped = [];

  const clean = (text, where = '') => {
    if (typeof text !== 'string' || text.trim() === '') return '';
    let value = text.replace(/\s+/gu, ' ').trim().replace(INTERNAL_PARENS, '');
    for (const [pattern, replacement] of REWRITES) value = value.replace(pattern, replacement);

    const kept = [];
    for (const sentence of splitSentences(value)) {
      const rule = DROP_RULES.find(([pattern]) => pattern.test(sentence));
      if (rule) dropped.push({ where, reason: rule[1], sentence });
      else kept.push(sentence);
    }
    return kept
      .join(' ')
      .replace(/\s+([.,;:])/gu, '$1')
      .trim();
  };

  return { clean, dropped };
};

/** La primera frase de un texto ya limpio. */
export const firstSentence = text => splitSentences(text)[0] ?? '';

/**
 * Revisa un texto ya generado. Devuelve lo que no puede quedar, con un tramo
 * del texto para ubicarlo. Una lista vacía es que está limpio.
 */
export const findForbidden = (text, where) => {
  const found = [];
  for (const [pattern, what] of FORBIDDEN) {
    const match = pattern.exec(text);
    if (!match) continue;
    const start = Math.max(0, match.index - 60);
    found.push(`${where}: trae ${what} («${text.slice(start, match.index + match[0].length + 40).replace(/\s+/gu, ' ')}»)`);
  }
  return found;
};
