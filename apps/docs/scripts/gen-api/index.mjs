#!/usr/bin/env node
// Genera la referencia de la API a partir de la copia pública del contrato
// (`openapi/olibia-v1.openapi.yaml`, que escribe `scripts/sync-openapi.mjs`
// sin las claves internas). Los textos pasan además por `sanitize.mjs`, como
// red de seguridad: lo normal es que no quite nada. Si quita algo, el
// generador se detiene: el contrato que sirve el sitio llevaría esa frase.
//
// Uso (desde la raíz del repo):
//   pnpm --filter docs gen:api             escribe las páginas y los datos
//   pnpm --filter docs gen:api --check     falla si lo generado quedó viejo
//   pnpm --filter docs gen:api --report    además lista lo que se quitó de los textos
//
// Escribe:
//   content/docs/api/reference/index.mdx        la portada de la referencia
//   content/docs/api/reference/<etiqueta>.mdx   una página por etiqueta
//   content/docs/api/reference/event-types.mdx  los tipos de evento y su entrega
//   lib/api/generated/index.json                el índice: etiquetas y operaciones
//   lib/api/generated/nav.json                  las subpáginas del menú
//   lib/api/generated/tags/<etiqueta>.json      el detalle de cada operación
//   public/openapi/olibia-v1.yaml               el contrato que sirve el sitio
//   public/openapi/olibia-v1.json               el mismo contrato, en JSON
//
// Nada de eso se edita a mano: se cambia el contrato y se vuelve a generar.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { buildModel } from './model.mjs';
import { buildPublicContract, PUBLIC_CONTRACT_DIR, PUBLIC_CONTRACT_FILES, PUBLIC_CONTRACT_URLS } from './public-contract.mjs';
import { firstSentence, splitSentences } from './sanitize.mjs';

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const repoRoot = resolve(appRoot, '../..');
const CONTRACT = join(repoRoot, 'openapi', 'olibia-v1.openapi.yaml');
const PAGES_DIR = join(appRoot, 'content/docs/api/reference');
const DATA_DIR = join(appRoot, 'lib/api/generated');
const PUBLIC_DIR = join(appRoot, PUBLIC_CONTRACT_DIR);
const BASE_SLUG = 'api/reference';
const EVENTS_SLUG = 'event-types';

const args = new Set(process.argv.slice(2));
const fail = (message) => {
  process.stderr.write(`gen-api: ${message}\n`);
  process.exit(1);
};

if (!existsSync(CONTRACT)) fail(`no existe ${relative(repoRoot, CONTRACT)}: corre \`node scripts/sync-openapi.mjs\` desde la raíz`);

const contractText = readFileSync(CONTRACT, 'utf8');
const contract = YAML.parse(contractText);
const model = buildModel(contract);
/** La versión de OpenAPI del contrato, sin el último número: `3.1`. */
const openApiVersion = String(contract.openapi ?? '').split('.').slice(0, 2).join('.');

const NOTICE = '{/* Generado por `pnpm --filter docs gen:api` a partir de openapi/olibia-v1.openapi.yaml. No lo edites a mano. */}';

/** Escapa lo que MDX leería como código: llaves y `<` fuera de un tramo de código. */
const escapeMdx = (text) =>
  text
    .split(/(`[^`]*`)/u)
    .map((part, index) => (index % 2 === 1 ? part : part.replace(/[{}<]/gu, (char) => `\\${char}`)))
    .join('');

const plain = (text) => text.replace(/`/gu, '');
const frontmatter = (fields) =>
  `---\n${Object.entries(fields)
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join('\n')}\n---`;

const countLabel = (count) => (count === 1 ? '1 operación' : `${count} operaciones`);

function tagPage(tag) {
  const [summary, ...rest] = splitSentences(tag.description);
  const description = summary ? plain(summary) : `Las operaciones de ${tag.title} de la API de Olibia.`;
  const blocks = [
    frontmatter({ title: tag.title, description, reference: tag.slug }),
    NOTICE,
    ...(rest.length > 0 ? [escapeMdx(rest.join(' '))] : []),
    ...tag.operations.map(
      (operation) => `<ApiOperation id="${operation.id}">\n\n## ${escapeMdx(operation.summary)} [#${operation.id}]\n\n</ApiOperation>`,
    ),
  ];
  return `${blocks.join('\n\n')}\n`;
}

function eventsPage(events) {
  const families = new Map();
  for (const type of events.types) {
    const family = type.split('.')[0];
    if (!families.has(family)) families.set(family, []);
    families.get(family).push(type);
  }
  // Con la descripción de cada tipo, una fila por tipo. Sin ella, una fila por familia.
  const described = events.types.every((type) => events.descriptions?.[type]);
  const cell = (text) => escapeMdx(text).replaceAll('|', '\\|');
  const table = described
    ? ['| Tipo | Cuándo se entrega |', '| --- | --- |', ...events.types.map((type) => `| \`${type}\` | ${cell(events.descriptions[type])} |`)]
    : ['| Familia | Tipos |', '| --- | --- |', ...[...families].map(([family, types]) => `| \`${family}\` | ${types.map((type) => `\`${type}\``).join(', ')} |`)];
  const blocks = [
    frontmatter({
      title: 'Tipos de evento',
      description: 'Los eventos que Olibia entrega por webhook y guarda en el diario de eventos, y la forma de cada entrega.',
      reference: EVENTS_SLUG,
    }),
    NOTICE,
    ...(events.types.length > 0
      ? [
          '## Tipos de evento [#tipos]',
          `La versión 1 tiene ${events.types.length} tipos de evento, en ${families.size} familias. Se pueden sumar tipos nuevos sin cambiar de versión: ignora los que no conozcas.`,
          table.join('\n'),
        ]
      : []),
    ...events.deliveries.map(
      (operation) => `<ApiOperation id="${operation.id}">\n\n## ${escapeMdx(operation.summary)} [#${operation.id}]\n\n</ApiOperation>`,
    ),
    'Lee más en [Webhooks y eventos](/api/webhooks-and-events).',
  ];
  return `${blocks.join('\n\n')}\n`;
}

function landingPage() {
  const total = model.tags.reduce((sum, tag) => sum + tag.operations.length, 0);
  const host = model.server.replace(/^https?:\/\//u, '');
  const extraPrefixes = model.prefixes.filter((prefix) => prefix !== '/v1');
  const self = model.tags.flatMap((tag) => tag.operations).find((operation) => operation.method === 'GET' && operation.path === '/v1/self');
  const cards = model.tags.map(
    (tag) => `<Card title=${JSON.stringify(tag.title)} href="/${BASE_SLUG}/${tag.slug}">\n${countLabel(tag.operations.length)}\n</Card>`,
  );
  const blocks = [
    frontmatter({
      title: 'Referencia',
      description: `La referencia reúne las ${total} operaciones de la API de Olibia, agrupadas por recurso, con sus parámetros, sus esquemas y un ejemplo de cada una.`,
      short: 'Todas las operaciones de la API, por recurso',
    }),
    NOTICE,
    `<PreviewNote>\nLa API pública todavía no está abierta. Esta referencia describe cómo va a funcionar, y la dirección \`${host}\` es un marcador.\n</PreviewNote>`,
    '## Dirección base',
    `\`\`\`text title="Base"\n${model.server}/v1\n\`\`\``,
    `Las rutas de cada operación se escriben a partir de esa dirección.${
      extraPrefixes.length > 0
        ? ` Algunas viven fuera del prefijo \`/v1\`: las que empiezan con ${extraPrefixes.map((prefix) => `\`${prefix}\``).join(', ').replace(/, ([^,]*)$/u, ' y $1')}.`
        : ''
    }`,
    '## Autenticación',
    'Cada pedido lleva una llave de API o un token en la cabecera `Authorization: Bearer`. El espacio y quien llama salen del token.',
    'Cada operación lista los alcances que exige. Un alcance nunca da más de lo que permite el rol.',
    ...(self ? [`\`\`\`bash title="curl"\n${self.examples.request[0].code}\n\`\`\``] : []),
    'Lee más en [Autenticación](/api/authentication).',
    '## Contrato OpenAPI',
    `Toda la referencia sale de un contrato OpenAPI${openApiVersion ? ` ${openApiVersion}` : ''}. Úsalo para generar un cliente o para importar la API en otra herramienta.`,
    `- [Contrato OpenAPI en YAML](${PUBLIC_CONTRACT_URLS.yaml})\n- [Contrato OpenAPI en JSON](${PUBLIC_CONTRACT_URLS.json})`,
    '## Recursos',
    `<Cards>\n${cards.join('\n')}\n</Cards>`,
    ...(model.events
      ? ['## Eventos', `Los tipos de evento y la forma de una entrega están en [Tipos de evento](/${BASE_SLUG}/${EVENTS_SLUG}).`]
      : []),
    'Lee más en [Convenciones](/api/conventions) y en [Errores](/api/conventions/errors).',
  ];
  return `${blocks.join('\n\n')}\n`;
}

const json = (value) => `${JSON.stringify(value, null, 1)}\n`;
const summaryOf = ({ id, method, path, summary, beta }) => ({ id, method, path, summary, ...(beta ? { beta } : {}) });

// Todo lo que se escribe, por ruta relativa a la app.
const outputs = new Map();
const pagePath = (name) => join('content/docs', BASE_SLUG, `${name}.mdx`);
const dataPath = (name) => join('lib/api/generated', name);

outputs.set(pagePath('index'), landingPage());
for (const tag of model.tags) {
  outputs.set(pagePath(tag.slug), tagPage(tag));
  outputs.set(dataPath(`tags/${tag.slug}.json`), json({ slug: tag.slug, title: tag.title, operations: tag.operations }));
}
if (model.events) {
  if (model.tags.some((tag) => tag.slug === EVENTS_SLUG)) fail(`una etiqueta del contrato ocupa el nombre ${EVENTS_SLUG}`);
  outputs.set(pagePath(EVENTS_SLUG), eventsPage(model.events));
  outputs.set(dataPath(`tags/${EVENTS_SLUG}.json`), json({ slug: EVENTS_SLUG, title: 'Tipos de evento', operations: model.events.deliveries }));
}

const pages = [
  ...model.tags.map((tag) => ({ title: tag.title, slug: `${BASE_SLUG}/${tag.slug}` })),
  ...(model.events ? [{ title: 'Tipos de evento', slug: `${BASE_SLUG}/${EVENTS_SLUG}` }] : []),
];
outputs.set(dataPath('nav.json'), json(pages));
outputs.set(
  dataPath('index.json'),
  json({
    source: { file: 'openapi/olibia-v1.openapi.yaml', sha256: createHash('sha256').update(contractText).digest('hex') },
    info: model.info,
    server: model.server,
    scopes: model.scopes,
    tags: model.tags.map((tag) => ({
      slug: tag.slug,
      name: tag.name,
      title: tag.title,
      description: firstSentence(tag.description),
      operations: tag.operations.map(summaryOf),
    })),
    ...(model.events ? { events: { slug: EVENTS_SLUG, types: model.events.types, operations: model.events.deliveries.map(summaryOf) } } : {}),
  }),
);

/** Los archivos generados que hoy están en disco. */
function existingFiles() {
  const list = [];
  const walk = (directory) => {
    if (!existsSync(directory)) return;
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const full = join(directory, entry.name);
      if (entry.isDirectory()) walk(full);
      else list.push(relative(appRoot, full));
    }
  };
  walk(PAGES_DIR);
  walk(DATA_DIR);
  walk(PUBLIC_DIR);
  return list;
}

// El contrato que sirve el sitio. No dice más que la referencia: si a la copia
// pública hubo que quitarle una frase para armar la referencia, el generador
// se detiene acá, antes de escribir nada.
const publicContract = buildPublicContract(contractText);
if (publicContract.problems.length > 0) {
  const shown = publicContract.problems.slice(0, 20).map((problem) => `  ${problem}`);
  const more = publicContract.problems.length > shown.length ? [`  y ${publicContract.problems.length - shown.length} más`] : [];
  fail(
    [
      `el contrato no se puede servir: la copia pública trae ${publicContract.problems.length} ${publicContract.problems.length === 1 ? 'dato interno' : 'datos internos'}`,
      ...shown,
      ...more,
      'Corrígelo en el contrato de origen y vuelve a correr `node scripts/sync-openapi.mjs`',
    ].join('\n'),
  );
}
if (model.dropped.length > 0) {
  fail(
    [
      `el contrato no se puede servir: la referencia le quitó ${model.dropped.length} ${model.dropped.length === 1 ? 'frase interna' : 'frases internas'} a la copia pública, y el contrato servido las llevaría`,
      ...model.dropped.slice(0, 20).map((item) => `  [${item.reason}] ${item.where}: ${item.sentence}`),
      'Corrígelo en el contrato de origen y vuelve a correr `node scripts/sync-openapi.mjs`',
    ].join('\n'),
  );
}
outputs.set(PUBLIC_CONTRACT_FILES.yaml, publicContract.yaml);
outputs.set(PUBLIC_CONTRACT_FILES.json, publicContract.json);

const stale = existingFiles().filter((file) => !outputs.has(file));
const changed = [...outputs].filter(([file, content]) => !existsSync(join(appRoot, file)) || readFileSync(join(appRoot, file), 'utf8') !== content).map(([file]) => file);

const operations = model.tags.reduce((sum, tag) => sum + tag.operations.length, 0);
const droppedByReason = model.dropped.reduce((counts, item) => ({ ...counts, [item.reason]: (counts[item.reason] ?? 0) + 1 }), {});
const summary =
  `${model.tags.length} etiquetas, ${operations} operaciones, ${model.events?.types.length ?? 0} tipos de evento; ` +
  `${model.dropped.length} frases internas quitadas (${Object.entries(droppedByReason).map(([reason, count]) => `${reason}: ${count}`).join(', ') || 'ninguna'})`;

// Qué le falta todavía al contrato, operación por operación. Un ejemplo que
// no viene escrito se arma a partir del esquema: sirve, pero dice menos.
const allOperations = model.tags.flatMap((tag) => tag.operations);
const lacking = {
  description: allOperations.filter((operation) => !operation.description),
  requestExample: allOperations.filter(
    (operation) => operation.requestBody && (operation.examples?.request ?? []).every((example) => example.generated),
  ),
  responseExample: allOperations.filter(
    (operation) => (operation.examples?.response ?? []).length > 0 && operation.examples.response.every((example) => example.generated),
  ),
};
const withBody = allOperations.filter((operation) => operation.requestBody).length;
const withJsonResponse = allOperations.filter((operation) => (operation.examples?.response ?? []).length > 0).length;
const coverage =
  `sin descripción: ${lacking.description.length} de ${allOperations.length}; ` +
  `sin ejemplo de pedido escrito: ${lacking.requestExample.length} de ${withBody} con cuerpo; ` +
  `sin ejemplo de respuesta escrito: ${lacking.responseExample.length} de ${withJsonResponse} con respuesta JSON`;

if (args.has('--report')) {
  for (const item of model.dropped) process.stdout.write(`[${item.reason}] ${item.where}: ${item.sentence}\n`);
  for (const [what, list] of Object.entries({
    'sin descripción': lacking.description,
    'sin ejemplo de pedido escrito': lacking.requestExample,
    'sin ejemplo de respuesta escrito': lacking.responseExample,
  })) {
    if (list.length > 0) process.stdout.write(`[${what}] ${list.map((operation) => operation.id).join(', ')}\n`);
  }
}
for (const warning of [...model.warnings, ...publicContract.warnings]) process.stderr.write(`gen-api: aviso: ${warning}\n`);

const removedExtensions = Object.entries(publicContract.removed).map(([key, count]) => `${count} \`${key}\``);
const served =
  `contrato servido en ${PUBLIC_CONTRACT_URLS.yaml} y ${PUBLIC_CONTRACT_URLS.json}: ` +
  `${publicContract.roles} permisos de rol en una frase; ` +
  `claves \`x-*\` que no salen: ${removedExtensions.join(', ') || 'ninguna'}`;

if (args.has('--check')) {
  if (changed.length > 0 || stale.length > 0) {
    for (const file of changed) process.stderr.write(`gen-api: desactualizado: ${file}\n`);
    for (const file of stale) process.stderr.write(`gen-api: sobra: ${file}\n`);
    fail('la referencia generada no coincide con el contrato: corre `pnpm --filter docs gen:api`');
  }
  process.stdout.write(`gen-api: al día. ${summary}\n`);
  process.stdout.write(`gen-api: ${coverage}\n`);
  process.stdout.write(`gen-api: ${served}\n`);
  process.exit(0);
}

for (const file of stale) rmSync(join(appRoot, file));
for (const [file, content] of outputs) {
  const target = join(appRoot, file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}
process.stdout.write(`gen-api: ${summary}\n`);
process.stdout.write(`gen-api: ${coverage}\n`);
process.stdout.write(`gen-api: ${served}\n`);
process.stdout.write(`gen-api: ${changed.length} archivos escritos, ${stale.length} borrados, ${outputs.size} en total\n`);
