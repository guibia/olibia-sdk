#!/usr/bin/env node
// Genera la página «Componentes» a partir del catálogo del SDK.
//
// Uso (desde la raíz del repo):
//   pnpm --filter docs gen:components           escribe la página
//   pnpm --filter docs gen:components --check   falla si la página quedó vieja
//
// De dónde sale cada cosa:
//
// - Los componentes, sus propiedades, sus tipos, sus valores por defecto, sus
//   eventos, sus hijos y dónde pueden ir: `packages/sdk/components.json`, que
//   el SDK genera con `catalog/native-app-manifest.json` (el catálogo de
//   Olibia) y `catalog/sdk-primitives.json` (lo que agrega el SDK).
// - Qué es cada componente y cada propiedad, en español: `texts.mjs`.
// - La muestra de cada uno: un archivo de `samples/src/components/`, que
//   `pnpm --filter docs check:samples` revisa contra el SDK compilado.
//
// Escribe `content/docs/sdk/components.mdx`. No se edita a mano.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMPONENTS, EVENTS, FORMATS, FORM_CONTROLS, GROUPS, PLACEMENTS, SHORTCUTS, sharedProp } from './texts.mjs';

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const repoRoot = resolve(appRoot, '..', '..');
const CATALOG_FILE = join(repoRoot, 'packages', 'sdk', 'components.json');
const CATALOG_HASH_FILE = join(repoRoot, 'catalog', 'catalog-hash.json');
const SAMPLES_DIR = join(appRoot, 'samples', 'src', 'components');
const OUTPUT = join(appRoot, 'content', 'docs', 'sdk', 'components.mdx');
const NOTICE =
  '{/* Generado por `pnpm --filter docs gen:components` a partir de packages/sdk/components.json. No lo edites a mano. */}';

/** Los nodos que no se escriben como componente: salen de `useForm`. */
const FORM_NODES = new Set(['form', 'field']);

const args = new Set(process.argv.slice(2));
const problems = [];
const fail = message => {
  process.stderr.write(`gen-components: ${message}\n`);
  process.exit(1);
};

if (!existsSync(CATALOG_FILE)) fail(`no existe ${relative(repoRoot, CATALOG_FILE)}: compila el SDK con \`pnpm --filter olibia build\``);
const catalog = JSON.parse(readFileSync(CATALOG_FILE, 'utf8'));
const sourceHash = JSON.parse(readFileSync(CATALOG_HASH_FILE, 'utf8')).sha256;
if (catalog.catalog.sha256 !== sourceHash) {
  fail('`packages/sdk/components.json` no sale del catálogo de `catalog/`: sus huellas no coinciden. Corre `pnpm --filter olibia generate`');
}

const nameOfType = new Map(catalog.components.map(component => [component.type, component.name]));

// ── Los tipos, a partir del esquema de cada propiedad ───────────────────────

const sameSet = (left, right) => left.length === right.length && left.every(item => right.includes(item));

const createTypes = defs => {
  const resolveRef = (schema, seen = new Set()) => {
    if (!schema?.$ref || seen.has(schema.$ref)) return schema ?? {};
    seen.add(schema.$ref);
    return resolveRef(defs[schema.$ref.split('/').pop()], seen);
  };
  const has = (schema, property) => Boolean(resolveRef(schema).properties?.[property]);
  /** Un valor que resuelve Olibia: `row()` o `template()`. */
  const isDynamicPart = schema => has(schema, '$ref') || has(schema, '$tpl');

  const typeOf = (input, depth = 0) => {
    const schema = resolveRef(input);
    if (depth > 4) return 'object';
    if (schema.anyOf) {
      const parts = schema.anyOf;
      if (parts.some(isDynamicPart)) {
        const plain = parts.filter(part => !isDynamicPart(part)).map(part => resolveRef(part));
        return plain.length === 1 && plain[0].type === 'string' ? 'TextValue' : 'DynamicValue';
      }
      return [...new Set(parts.map(part => typeOf(part, depth + 1)))].join(' | ');
    }
    if (schema.enum) {
      if (sameSet(schema.enum, catalog.formats)) return 'ValueFormat';
      return schema.enum.map(value => (typeof value === 'string' ? `'${value}'` : String(value))).join(' | ');
    }
    if (schema.const !== undefined) return typeof schema.const === 'string' ? `'${schema.const}'` : String(schema.const);
    if (schema.type === 'array') {
      const item = typeOf(schema.items, depth + 1);
      return `${item.includes(' | ') ? `(${item})` : item}[]`;
    }
    if (schema.type === 'object') {
      const query = resolveRef(schema.properties?.$query);
      if (query?.const === 'records') return 'RecordsQuery';
      if (query?.const === 'aggregate') return 'AggregateQuery';
      if (!schema.properties) return 'object';
      const required = schema.required ?? [];
      const fields = Object.entries(schema.properties).map(
        ([name, property]) => `${name}${required.includes(name) ? '' : '?'}: ${typeOf(property, depth + 1)}`
      );
      return `{ ${fields.join('; ')} }`;
    }
    if (Array.isArray(schema.type)) return schema.type.map(type => (type === 'integer' ? 'number' : type)).join(' | ');
    return schema.type === 'integer' ? 'number' : (schema.type ?? 'unknown');
  };

  /** Los topes que el esquema pone, como frases. */
  const limitsOf = input => {
    const schema = resolveRef(input);
    const numeric = schema.anyOf ? (schema.anyOf.map(part => resolveRef(part)).find(part => part.minimum !== undefined || part.maximum !== undefined) ?? schema) : schema;
    const limits = [];
    if (schema.type === 'array') {
      if (schema.minItems !== undefined && schema.maxItems !== undefined) limits.push(`De ${schema.minItems} a ${schema.maxItems} elementos.`);
      else if (schema.maxItems !== undefined) limits.push(`Hasta ${schema.maxItems} elementos.`);
    }
    if (schema.maxLength !== undefined) limits.push(`Hasta ${schema.maxLength} caracteres.`);
    if (numeric.minimum !== undefined && numeric.maximum !== undefined) limits.push(`De ${numeric.minimum} a ${numeric.maximum}.`);
    else if (numeric.maximum !== undefined) limits.push(`Hasta ${numeric.maximum}.`);
    if (numeric.exclusiveMinimum !== undefined) limits.push(`Mayor que ${numeric.exclusiveMinimum}.`);
    return limits;
  };

  return { typeOf, limitsOf };
};

/** Tipos del SDK que dicen más que el esquema tal como viaja. */
const SHARED_TYPES = { rows: 'LiteralRow[]', points: 'LiteralPoint[]' };

// ── Las piezas de la página ─────────────────────────────────────────────────

const anchorOf = name =>
  name
    .replace(/([a-z])([A-Z])/gu, '$1-$2')
    .replace(/\./gu, '-')
    .toLowerCase();
const code = text => `\`${text}\``;
/** Dentro de una celda de tabla, una barra se escapa. */
const cell = text => text.replaceAll('|', '\\|');
const literal = value => (typeof value === 'string' ? `'${value}'` : JSON.stringify(value));
const list = items => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items.at(-1)}`);

const sampleOf = (name, file) => {
  const path = join(SAMPLES_DIR, `${file}.tsx`);
  if (!existsSync(path)) {
    problems.push(`${name}: falta su muestra en ${relative(appRoot, path)}`);
    return '';
  }
  return ['```tsx', readFileSync(path, 'utf8').trim(), '```'].join('\n');
};

const samplePart = (name, texts) => {
  if (texts.sample) return sampleOf(name, texts.sample);
  if (texts.sampleOf) return `Aparece en la muestra de [${code(texts.sampleOf)}](#${anchorOf(texts.sampleOf)}).`;
  problems.push(`${name}: no dice cuál es su muestra (\`sample\` o \`sampleOf\`)`);
  return '';
};

const placementLine = placements => {
  const names = placements.map(placement => PLACEMENTS[placement] ?? placement);
  const missing = Object.keys(PLACEMENTS).filter(placement => !placements.includes(placement));
  if (missing.length === 0) return 'Va en cualquier lugar: páginas, pestañas de registro y widgets.';
  return `Va en ${list(names)}. No va en ${list(missing.map(placement => PLACEMENTS[placement]))}.`;
};

/** Los componentes que un hueco acepta, con el nombre con que se escriben. */
const acceptedNames = accepts =>
  accepts.flatMap(type => {
    if (type === 'form') return ['un formulario de `useForm`'];
    if (type === 'text') return ['`Typography`', '`TextBlock`'];
    if (FORM_NODES.has(type)) return [];
    return [code(nameOfType.get(type) ?? type)];
  });

const slotLines = slots => {
  const lines = [];
  for (const [name, slot] of Object.entries(slots ?? {})) {
    const top = slot.max !== undefined ? `, hasta ${slot.max}` : '';
    const accepted = slot.accepts === '*' ? 'cualquier componente' : list(acceptedNames(slot.accepts));
    if (name === 'children') lines.push(`Hijos: ${accepted}${top}.`);
    else lines.push(`En la propiedad ${code(name)} va ${accepted}${top}.`);
  }
  return lines;
};

const propsTable = (component, texts) => {
  const { typeOf, limitsOf } = createTypes(component.props.$defs ?? {});
  const properties = component.props.properties ?? {};
  const required = component.props.required ?? [];
  const known = texts.props ?? {};

  for (const name of Object.keys(known)) {
    if (!(name in properties)) problems.push(`${component.name}: \`texts.mjs\` describe \`${name}\`, que ya no está en el catálogo`);
  }

  const rows = Object.entries(properties).map(([name, schema]) => {
    const about = known[name] ?? sharedProp(name);
    if (!about) problems.push(`${component.name}: falta el texto de la propiedad \`${name}\` en \`texts.mjs\``);
    // Lo que se puede pasar como texto hijo no es obligatorio como propiedad.
    const isText = component.textProp === name;
    const optional = !required.includes(name) || isText;
    const type = texts.types?.[name] ?? SHARED_TYPES[name] ?? typeOf(schema);
    const notes = [
      about ?? '',
      ...limitsOf(schema),
      ...(name in (component.defaults ?? {}) ? [`Por defecto, ${code(literal(component.defaults[name]))}.`] : []),
      ...(isText ? ['También se puede pasar como texto hijo.'] : [])
    ].filter(Boolean);
    return { name, optional, line: `| ${code(`${name}${optional ? '?' : ''}`)} | ${cell(code(type))} | ${cell(notes.join(' '))} |` };
  });
  if (rows.length === 0) return 'No lleva propiedades.';
  // Las obligatorias van primero; el resto, en el orden del catálogo.
  const ordered = [...rows.filter(row => !row.optional), ...rows.filter(row => row.optional)];
  return ['| Propiedad | Tipo | Qué es |', '| --- | --- | --- |', ...ordered.map(row => row.line)].join('\n');
};

const componentSection = component => {
  const texts = COMPONENTS[component.name];
  if (!texts) {
    problems.push(`${component.name}: falta en \`texts.mjs\``);
    return '';
  }
  const events = component.events.map(event => {
    if (!EVENTS[event]) problems.push(`${component.name}: falta el texto del evento \`${event}\` en \`texts.mjs\``);
    return `- ${EVENTS[event] ?? code(event)}`;
  });
  return [
    `### ${component.name} [#${anchorOf(component.name)}]`,
    texts.purpose,
    [texts.useWhen, texts.avoid].filter(Boolean).join(' '),
    propsTable(component, texts),
    [...slotLines(component.slots), placementLine(component.placements)].join(' '),
    ...(events.length > 0 ? ['Eventos:', events.join('\n')] : []),
    samplePart(component.name, texts)
  ]
    .filter(Boolean)
    .join('\n\n');
};

const shortcutSection = (name, texts) => {
  const parts = [`### ${name} [#${anchorOf(name)}]`, texts.purpose, texts.useWhen];
  if (texts.labels) {
    parts.push(
      ['| Componente | Qué es |', '| --- | --- |', ...texts.exports.map(item => `| ${code(item)} | ${texts.labels[item]} |`)].join('\n'),
      ['| Propiedad | Tipo | Qué es |', '| --- | --- | --- |', ...Object.entries(texts.props ?? {}).map(([prop, about]) => `| ${code(`${prop}?`)} | ${code('TextValue')} | ${about} |`)].join('\n')
    );
  }
  parts.push(samplePart(name, texts));
  return parts.filter(Boolean).join('\n\n');
};

// ── La página ───────────────────────────────────────────────────────────────

const components = catalog.components.filter(component => !FORM_NODES.has(component.type));
for (const name of Object.keys(COMPONENTS)) {
  if (!components.some(component => component.name === name)) problems.push(`\`texts.mjs\` describe \`${name}\`, que ya no está en el catálogo`);
}

// Cada atajo del catálogo (lo que no sale de `useForm`) tiene que estar descrito.
const shortcutExports = Object.entries(catalog.exports).filter(([, entry]) => entry.from !== 'useForm');
const describedShortcuts = new Set(Object.values(SHORTCUTS).flatMap(texts => texts.exports));
for (const [name] of shortcutExports) {
  if (!describedShortcuts.has(name)) problems.push(`falta el atajo \`${name}\` en \`texts.mjs\``);
}
const formControls = Object.entries(catalog.exports).filter(([, entry]) => entry.from === 'useForm');
for (const [name] of formControls) {
  if (!FORM_CONTROLS[name]) problems.push(`falta el control \`${name}\` de \`useForm\` en \`texts.mjs\``);
}
for (const format of catalog.formats) {
  if (!FORMATS[format]) problems.push(`falta el formato \`${format}\` en \`texts.mjs\``);
}

const groupSections = GROUPS.map(group => {
  const own = components.filter(component => component.category === group.key);
  const shortcuts = Object.entries(SHORTCUTS).filter(([, texts]) => texts.group === group.key);
  return {
    group,
    names: [...own.map(component => component.name), ...shortcuts.map(([name]) => name)],
    body: [
      `## ${group.title} [#${group.id}]`,
      group.intro,
      ...own.map(componentSection),
      ...shortcuts.map(([name, texts]) => shortcutSection(name, texts))
    ].join('\n\n')
  };
});

const grouped = new Set(GROUPS.map(group => group.key));
for (const component of components) {
  if (!grouped.has(component.category)) problems.push(`${component.name}: la categoría \`${component.category}\` no tiene grupo en \`texts.mjs\``);
}

const total = groupSections.reduce((sum, section) => sum + section.names.length, 0);

const page = [
  '---',
  'title: Componentes',
  'description: Los componentes con los que una app describe su interfaz, con sus propiedades, sus eventos y una muestra de cada uno.',
  'short: Las piezas con las que una app describe su interfaz',
  '---',
  '',
  NOTICE,
  '',
  '## Resumen',
  '',
  'Una app no dibuja su interfaz: la describe con componentes y Olibia la pinta con su design system. Por eso ningún componente lleva clases, colores ni tamaños.',
  '',
  'Todos se importan de `olibia/client`.',
  '',
  '| Grupo | Componentes |',
  '| --- | --- |',
  ...groupSections.map(({ group, names }) => `| [${group.title}](#${group.id}) | ${names.map(name => `[${code(name)}](#${anchorOf(name)})`).join(', ')} |`),
  `| [Formularios](#formularios) | ${formControls.map(([name]) => code(name)).join(', ')} |`,
  '',
  '## Reglas para todos [#reglas]',
  '',
  '- Una propiedad con `?` es opcional.',
  '- El texto hijo de un componente pasa a su propiedad de texto: `<Button>Guardar nombre</Button>` es lo mismo que `<Button label="Guardar nombre" />`.',
  '- Un evento es una función. Si devuelve una promesa, el control muestra la carga hasta que termina.',
  '- `null` y `undefined` en una propiedad significan «sin valor».',
  '- `Table`, `List` y `Chart` reciben una consulta que corre Olibia o datos propios. Lee más en [Datos](/sdk/data).',
  '- Los textos que ve la persona nunca muestran un nombre interno. Una acción nombra su efecto.',
  '',
  '## Tipos de valor [#tipos]',
  '',
  '| Tipo | Qué acepta |',
  '| --- | --- |',
  '| `TextValue` | Un texto. En `List`, también un valor de la fila, armado con `row()` o con `template()` |',
  '| `DynamicValue` | Un texto, un número, sí o no, o un valor de la fila |',
  '| `ValueFormat` | Cómo se muestra un valor. Ver la tabla de abajo |',
  '| `RecordsQuery` | Una consulta de registros, armada con `recordsQuery()` |',
  '| `AggregateQuery` | Un agregado, armado con `aggregateQuery()` |',
  '| `LiteralRow` | Una fila propia: un objeto con su `id` y sus campos |',
  '| `LiteralPoint` | Un punto propio de una gráfica: `label` y `value` |',
  `| \`IconName\` | El nombre de un ícono. Ver [Íconos](#iconos) |`,
  '| `Destination` | Un destino dentro de Olibia, armado con `Destinations` |',
  '',
  '| Formato | Cómo se muestra |',
  '| --- | --- |',
  ...catalog.formats.map(format => `| ${code(format)} | ${FORMATS[format] ?? ''} |`),
  '',
  ...groupSections.flatMap(section => [section.body, '']),
  '## Formularios [#formularios]',
  '',
  'Un formulario no se arma con componentes sueltos: `useForm` devuelve el formulario y sus controles, ya atados a un esquema.',
  '',
  '| Control | Qué captura |',
  '| --- | --- |',
  ...formControls.map(([name]) => `| ${code(name)} | ${FORM_CONTROLS[name] ?? ''} |`),
  '',
  'Lee más en [Formularios](/sdk/forms).',
  '',
  '## Íconos [#iconos]',
  '',
  `\`IconName\` es uno de ${catalog.icons.length} nombres. Se usa en el ícono de la app, en el de una página, en el de una extensión y en \`Button\`.`,
  '',
  `El ícono de la app lleva además un color, \`IconColor\`: ${list(catalog.iconColors.map(code))}.`,
  '',
  '<Faq>',
  `<Question title="Los ${catalog.icons.length} nombres de ícono">`,
  '',
  catalog.icons.map(code).join(' '),
  '',
  '</Question>',
  '</Faq>',
  '',
  'Lee más en [Lugares](/sdk/places), [Formularios](/sdk/forms) y [Datos](/sdk/data).',
  ''
].join('\n');

if (problems.length > 0) {
  for (const message of problems) process.stderr.write(`gen-components: ${message}\n`);
  fail(`${problems.length} ${problems.length === 1 ? 'problema' : 'problemas'}: completa \`scripts/gen-components/texts.mjs\` o las muestras`);
}

const summary = `${total} componentes en ${GROUPS.length} grupos, ${formControls.length} controles de formulario, ${catalog.icons.length} íconos; catálogo ${catalog.catalog.sha256.slice(0, 12)}`;
const current = existsSync(OUTPUT) ? readFileSync(OUTPUT, 'utf8') : null;

if (args.has('--check')) {
  if (current !== page) fail('la página de componentes no coincide con el catálogo: corre `pnpm --filter docs gen:components`');
  process.stdout.write(`gen-components: al día. ${summary}\n`);
  process.exit(0);
}

writeFileSync(OUTPUT, page);
process.stdout.write(`gen-components: ${summary}\n`);
process.stdout.write(`gen-components: ${current === page ? 'sin cambios' : 'página escrita'} en ${relative(appRoot, OUTPUT)}\n`);
