// ── Buscar en un conjunto chico de textos, sin red ──────────────────────────
//
// La documentación y el índice de la API caben en memoria: alcanza con un
// buscador por palabras. Cada documento aporta campos con un peso (el título
// pesa más que el cuerpo); una palabra rara vale más que una común, y un
// documento que tiene todas las palabras de la búsqueda queda arriba.

const STOPWORDS = new Set([
  // Español
  'a', 'al', 'como', 'con', 'cual', 'de', 'del', 'el', 'en', 'es', 'esta', 'este', 'la', 'las', 'lo', 'los', 'mas', 'mi', 'no', 'o',
  'para', 'por', 'que', 'se', 'si', 'sin', 'su', 'sus', 'un', 'una', 'uno', 'unos', 'unas', 'y', 'ya',
  // Inglés
  'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'how', 'in', 'is', 'it', 'of', 'on', 'or', 'the', 'to', 'with'
]);

/** Minúsculas y sin tildes: «Acción» y «accion» son la misma palabra. */
export const normalize = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Las palabras de un texto. `queryRecords` da `query` y `records`. */
export const tokenize = (text: string): string[] =>
  normalize(text.replace(/([a-z0-9])([A-Z])/g, '$1 $2'))
    .split(/[^a-z0-9]+/)
    .filter(token => token.length > 1 && !STOPWORDS.has(token));

/** Si dos palabras son la misma con otra terminación: `accion` y `acciones`, `busca` y `buscar`. */
const sameStem = (a: string, b: string): boolean => {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= 4 && long.startsWith(short) && long.length - short.length <= 3;
};

export interface SearchField {
  text: string;
  weight: number;
}

export interface SearchDocument<T> {
  item: T;
  fields: readonly SearchField[];
}

export interface SearchHit<T> {
  item: T;
  score: number;
  /** Las palabras de la búsqueda que el documento tiene. */
  matched: string[];
}

export interface SearchIndex<T> {
  search(query: string, limit: number): SearchHit<T>[];
  readonly size: number;
}

/** Cuánto vale una coincidencia por terminación frente a una exacta. */
const STEM_MATCH = 0.6;
/** Con cuántas repeticiones deja de sumar una palabra, y cuánto pesa el largo del campo (como en BM25). */
const SATURATION = 1.2;
const LENGTH_WEIGHT = 0.6;
/** Un resultado con menos que esta parte del puntaje del mejor no se devuelve. */
const RELEVANCE_FLOOR = 0.15;

export const createSearchIndex = <T>(documents: readonly SearchDocument<T>[]): SearchIndex<T> => {
  const tokens = documents.map(document => document.fields.map(field => tokenize(field.text)));
  // El largo medio de cada campo (el primero, el segundo...): un resumen de tres palabras que
  // tiene las dos de la búsqueda responde mejor que uno de quince.
  const averageLength: number[] = [];
  tokens.forEach(fields =>
    fields.forEach((field, position) => {
      averageLength[position] = (averageLength[position] ?? 0) + field.length / documents.length;
    })
  );

  // Por documento: cada palabra con su peso, ya saturado (repetirla veinte veces no la hace veinte veces mejor).
  const weights = documents.map((document, index) => {
    const perToken = new Map<string, number>();
    document.fields.forEach((field, position) => {
      const fieldTokens = tokens[index]?.[position] ?? [];
      const counts = new Map<string, number>();
      for (const token of fieldTokens) counts.set(token, (counts.get(token) ?? 0) + 1);
      const length = fieldTokens.length / Math.max(averageLength[position] ?? 1, 1);
      for (const [token, count] of counts) {
        perToken.set(token, (perToken.get(token) ?? 0) + (field.weight * count) / (count + SATURATION * (1 - LENGTH_WEIGHT + LENGTH_WEIGHT * length)));
      }
    });
    return perToken;
  });

  const frequency = new Map<string, number>();
  for (const perToken of weights) {
    for (const token of perToken.keys()) frequency.set(token, (frequency.get(token) ?? 0) + 1);
  }
  const vocabulary = [...frequency.keys()];
  const rarity = (token: string): number => {
    const count = frequency.get(token) ?? 0;
    return Math.log(1 + (documents.length - count + 0.5) / (count + 0.5));
  };

  const search = (query: string, limit: number): SearchHit<T>[] => {
    const terms = [...new Set(tokenize(query))];
    if (terms.length === 0) return [];
    // Cada palabra de la búsqueda con las del vocabulario que cuentan como ella.
    const expanded = terms.map(term => ({
      term,
      variants: vocabulary.flatMap(token =>
        token === term ? [{ token, factor: 1 }] : sameStem(token, term) ? [{ token, factor: STEM_MATCH }] : []
      )
    }));

    const hits: SearchHit<T>[] = [];
    weights.forEach((perToken, index) => {
      let score = 0;
      const matched: string[] = [];
      for (const { term, variants } of expanded) {
        let best = 0;
        for (const { token, factor } of variants) {
          const weight = perToken.get(token);
          if (weight !== undefined) best = Math.max(best, weight * factor * rarity(token));
        }
        if (best > 0) {
          score += best;
          matched.push(term);
        }
      }
      const document = documents[index];
      if (score === 0 || !document) return;
      // Tener todas las palabras pesa más que tener una muchas veces.
      const coverage = matched.length / terms.length;
      hits.push({ item: document.item, score: score * coverage * coverage, matched });
    });

    hits.sort((a, b) => b.score - a.score);
    // Lo que apenas roza la búsqueda es ruido: queda afuera.
    const floor = (hits[0]?.score ?? 0) * RELEVANCE_FLOOR;
    return hits.filter(hit => hit.score >= floor).slice(0, limit);
  };

  return { search, size: documents.length };
};

export interface Snippet {
  /** El título de la sección donde está el tramo, si tiene. */
  heading: string | null;
  text: string;
}

/** Una fila de una tabla de Markdown, como texto corrido. */
const rowText = (line: string): string =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map(cell => cell.trim())
    .filter(cell => cell !== '')
    .join(': ');

const clip = (text: string, max: number): string => (text.length <= max ? text : `${text.slice(0, max - 3).trimEnd()}...`);

/**
 * El tramo de un Markdown que mejor responde a una búsqueda: el párrafo con
 * más palabras de la búsqueda, con el título de su sección.
 */
export const snippetOf = (markdown: string, query: string, max = 240): Snippet | null => {
  const terms = [...new Set(tokenize(query))];
  if (terms.length === 0) return null;
  let heading: string | null = null;
  let best: { heading: string | null; text: string; score: number } | null = null;
  let inCode = false;

  for (const block of markdown.split(/\n{2,}/)) {
    const text = block.trim();
    if (text === '') continue;
    // Un bloque de código puede traer líneas en blanco: se salta entero.
    const fences = (text.match(/^```/gm) ?? []).length;
    if (inCode || fences > 0) {
      if (fences % 2 === 1) inCode = !inCode;
      continue;
    }
    const title = /^#{1,6} (.+)$/.exec(text);
    if (title?.[1]) {
      heading = title[1].trim();
      continue;
    }
    // De una tabla o de una lista se elige la fila o el elemento, no el bloque entero.
    const isTable = text.startsWith('|');
    const isList = /^(?:[-*]|\d+\.) /.test(text);
    const candidates = isTable
      ? text.split('\n').filter(line => !/^\|[\s:|-]+\|$/.test(line.trim()))
      : isList
        ? text.split(/\n(?=(?:[-*]|\d+\.) )/)
        : [text];
    for (const candidate of candidates) {
      const tokens = tokenize(candidate);
      const score = terms.filter(term => tokens.some(token => token === term || sameStem(token, term))).length;
      if (score > 0 && (!best || score > best.score)) best = { heading, text: isTable ? rowText(candidate) : candidate, score };
    }
  }
  if (!best) return null;
  return { heading: best.heading, text: clip(best.text.replace(/\s+/g, ' '), max) };
};
