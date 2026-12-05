import { issueOf, type Issue } from '../issues';
import type { ReadyProject } from '../project/load';
import { CONFIG_FILE } from '../project/paths';

// ── Reglas de diseño de los textos ──────────────────────────────────────────
//
// Las mismas que Olibia revisa al subir una versión: son advertencias, no
// bloquean. Miran los textos que el manifiesto pone en el menú, en la ficha y
// en el buscador.

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
/** `close_date`, `owner_id`: minúsculas unidas por guion bajo. */
const SNAKE_CASE = /^[a-z][a-z0-9]*(_[a-z0-9]+)+$/;
/** `closeDate`, `ownerId`: una palabra en camelCase. */
const CAMEL_CASE = /^[a-z]{2,}[a-z0-9]*([A-Z][a-z0-9]+)+$/;
/** Una ref suelta dentro de una frase: «Filtrado por stage_id». */
const SNAKE_TOKEN = /(^|[^\p{L}\p{N}_])[a-z][a-z0-9]*(_[a-z0-9]+)+(?![\p{L}\p{N}_])/u;
/** Guion largo o guion medio. */
const LONG_DASH = /[\u2014\u2013]/;

const VAGUE_ACTION_LABELS = new Set([
  'aceptar',
  'ok',
  'okay',
  'enviar',
  'confirmar',
  'continuar',
  'listo',
  'si',
  'sí',
  'submit',
  'send',
  'accept',
  'run',
  'ejecutar'
]);

const ACTION_TYPES = new Set(['record-action', 'bulk-record-action', 'object-action', 'command']);

const normalized = (text: string): string =>
  text
    .trim()
    .toLowerCase()
    .replace(/[.!¡¿?]+/g, '');

/** Un texto que es, o que nombra, algo interno: una ref, una key o un id. */
export const showsInternalName = (text: string): boolean => {
  const value = text.trim();
  if (value === '') return false;
  return SNAKE_CASE.test(value) || CAMEL_CASE.test(value) || UUID.test(value) || SNAKE_TOKEN.test(value);
};

/** Mayúsculas sostenidas: dos palabras o más, todas en mayúscula. */
export const isAllCaps = (text: string): boolean => {
  const words = text.match(/\p{L}{2,}/gu) ?? [];
  return words.length >= 2 && words.every(word => word === word.toUpperCase());
};

const textIssues = (text: string, what: string, file: string, line: number | null): Issue[] => {
  const issues: Issue[] = [];
  if (showsInternalName(text)) {
    issues.push(
      issueOf(
        'internal_name_visible',
        `${what} «${text}» parece un nombre interno. Quien usa la app tiene que ver el nombre que conoce, nunca una ref ni un id.`,
        file,
        line
      )
    );
  }
  if (LONG_DASH.test(text)) {
    issues.push(issueOf('long_dash', `${what} «${text}» tiene un guion largo. Usa el guion corto \`-\`.`, file, line));
  }
  if (isAllCaps(text)) {
    issues.push(
      issueOf('all_caps_label', `${what} «${text}» va todo en mayúsculas. Escríbelo como una frase: solo la primera letra en mayúscula.`, file, line)
    );
  }
  return issues;
};

/** Las advertencias de diseño sobre los textos que la app declara. */
export const designIssues = (project: ReadyProject): Issue[] => {
  const { config, discovery } = project;
  const issues: Issue[] = [...textIssues(config.name, 'El nombre de la app', CONFIG_FILE, null)];
  if (config.description) issues.push(...textIssues(config.description, 'La descripción de la app', CONFIG_FILE, null));
  for (const page of discovery.pages) {
    issues.push(...textIssues(page.name, 'El nombre de la página', page.file, page.line));
  }
  for (const extension of discovery.extensions) {
    if (ACTION_TYPES.has(extension.type) && VAGUE_ACTION_LABELS.has(normalized(extension.label))) {
      issues.push(
        issueOf(
          'vague_action_label',
          `El rótulo «${extension.label}» no dice qué hace la acción. Nombra su efecto, como «Iniciar cobranza» o «Crear negocio».`,
          extension.file,
          extension.line
        )
      );
    }
    issues.push(...textIssues(extension.label, 'El rótulo', extension.file, extension.line));
  }
  return issues;
};
