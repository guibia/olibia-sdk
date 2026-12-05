// Arma el contrato OpenAPI que el sitio sirve en `/openapi/olibia-v1.yaml` y
// en `/openapi/olibia-v1.json`. Sale de la misma copia pública de la que sale
// la referencia (`openapi/olibia-v1.openapi.yaml`) y no dice más que ella:
//
// - `x-displayName`, `x-beta` y `x-enumDescriptions` pasan tal cual: la
//   referencia ya los muestra (el título de cada grupo, la marca de beta y lo
//   que significa cada valor). `x-sse-events` también pasa: la descripción de
//   los eventos del constructor remite a sus ejemplos.
// - `x-permissions` conserva su lugar, pero su valor es la frase que muestra
//   la referencia. Las claves del rol nunca salen tal cual.
// - `x-stability` no sale: la referencia no lo muestra.
// - Cualquier otra clave `x-*` tampoco sale, y el generador avisa: hay que
//   decidir en cuál de las listas de abajo va.
// - `x-ticket` y `x-internal-notes` ya los quitó `scripts/sync-openapi.mjs`.
//   Acá se vuelve a revisar la copia: si nombra una de las dos o trae un
//   código de ticket, el contrato no se sirve.
//
// Los textos no se tocan: son los de la copia pública. Si la referencia tuvo
// que quitarle una frase a esa copia, `index.mjs` se detiene sin escribir nada.

import YAML from 'yaml';
import { roleSentenceOf } from './model.mjs';
import { TICKET_CODE } from './sanitize.mjs';

/** Dónde quedan los archivos, relativo a la app. `public/` se sirve desde la raíz del sitio. */
export const PUBLIC_CONTRACT_DIR = 'public/openapi';
export const PUBLIC_CONTRACT_FILES = { yaml: `${PUBLIC_CONTRACT_DIR}/olibia-v1.yaml`, json: `${PUBLIC_CONTRACT_DIR}/olibia-v1.json` };
/** La dirección de cada archivo en el sitio. */
export const PUBLIC_CONTRACT_URLS = { yaml: '/openapi/olibia-v1.yaml', json: '/openapi/olibia-v1.json' };

/** Las claves `x-*` que la referencia ya muestra: pasan tal cual. */
const KEPT_EXTENSIONS = new Set(['x-displayName', 'x-beta', 'x-enumDescriptions', 'x-sse-events']);
/** La que la referencia dice en una frase: su valor se cambia por esa frase. */
const ROLE_EXTENSION = 'x-permissions';
/** Las que se sabe que la referencia no muestra: no salen, sin aviso. */
const DROPPED_EXTENSIONS = new Set(['x-stability']);
/** Las que una copia pública nunca nombra. */
const INTERNAL_KEYS = ['x-ticket', 'x-internal-notes'];

/** El encabezado del archivo YAML: reemplaza al de la copia pública. */
const HEADER = [
  ' API de Olibia - contrato OpenAPI 3.1',
  '',
  ' El contrato público de la API de Olibia: de él sale la referencia de la documentación.',
  ' También está en JSON, en `olibia-v1.json`. Este archivo se genera: no se edita a mano.',
].join('\n');

const keyOf = (pair) => (YAML.isScalar(pair.key) ? String(pair.key.value) : '');

/**
 * Si una clave es un dato y no una extensión del contrato: el nombre de una
 * propiedad de un esquema, o cualquier cosa dentro de un ejemplo.
 */
const isData = (ancestors) =>
  ancestors.at(-1) === 'properties' ||
  ancestors.some((key, index) => (key === 'example' || key === 'examples') && ancestors[index - 1] !== 'properties');

/**
 * Lo que la copia pública no puede traer, con su línea. Es la misma revisión
 * de `scripts/sync-openapi.mjs --check`: el contrato servido solo sale de una
 * copia que la pasa.
 */
function problemsOf(text) {
  const problems = [];
  const keyPattern = new RegExp(`(?<![\\w-])(${INTERNAL_KEYS.join('|')})(?![\\w-])`, 'u');
  text.split('\n').forEach((line, index) => {
    const key = keyPattern.exec(line);
    if (key) problems.push(`línea ${index + 1}: nombra la clave interna \`${key[1]}\``);
    const ticket = TICKET_CODE.exec(line);
    if (ticket) problems.push(`línea ${index + 1}: el código de ticket \`${ticket[0]}\``);
  });
  return problems;
}

/**
 * El contrato que sirve el sitio, en YAML y en JSON.
 *
 * - `removed`: cuántas veces se quitó cada clave `x-*`.
 * - `roles`: cuántas operaciones llevan su permiso de rol en una frase.
 * - `warnings`: lo que hay que mirar (una clave `x-*` que nadie decidió, un
 *   permiso de rol sin frase).
 * - `problems`: lo que impide servirlo. Con alguno, no se escribe.
 */
export function buildPublicContract(contractText) {
  const document = YAML.parseDocument(contractText);
  if (document.errors.length > 0) throw new Error(`El contrato no es YAML válido: ${document.errors[0].message}`);

  const removed = {};
  const undecided = new Set();
  const untranslated = new Set();
  let roles = 0;

  YAML.visit(document, {
    Pair(_key, pair, path) {
      const key = keyOf(pair);
      if (!key.startsWith('x-') || KEPT_EXTENSIONS.has(key)) return undefined;
      if (isData(path.filter((node) => YAML.isPair(node)).map(keyOf))) return undefined;

      if (key === ROLE_EXTENSION) {
        const { sentence, missing } = roleSentenceOf(pair.value?.toJSON?.() ?? null);
        for (const permission of missing) untranslated.add(String(permission));
        if (sentence) {
          pair.value = document.createNode(sentence);
          roles += 1;
          // La frase ya está en su lugar: no hay nada más que recorrer acá.
          return YAML.visit.SKIP;
        }
      } else if (!DROPPED_EXTENSIONS.has(key) && !INTERNAL_KEYS.includes(key)) undecided.add(key);

      removed[key] = (removed[key] ?? 0) + 1;
      return YAML.visit.REMOVE;
    },
  });
  document.commentBefore = HEADER;

  const yaml = document.toString({ lineWidth: 0 });
  const json = `${JSON.stringify(document.toJS(), null, 2)}\n`;
  const warnings = [
    ...[...undecided].map(
      (key) => `el contrato trae la clave \`${key}\`, que la referencia no muestra: no sale en el contrato servido. Súmala a KEPT_EXTENSIONS o a DROPPED_EXTENSIONS en scripts/gen-api/public-contract.mjs`,
    ),
    ...(untranslated.size > 0 ? [`el contrato servido lleva permisos de rol sin su frase: ${[...untranslated].join(', ')}`] : []),
  ];
  return { yaml, json, removed, roles, warnings, problems: problemsOf(contractText) };
}
