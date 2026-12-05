// Arma el catálogo de componentes que consultan `list_components` y
// `get_component`. Sale de dos archivos que el SDK ya genera:
//
//   packages/sdk/components.json
//     Cada componente con su propósito, sus lugares, sus eventos y sus ranuras.
//   packages/runtime/src/client/components.generated.ts
//     Las propiedades de cada componente con el tipo de TypeScript que ve
//     quien escribe una app. De ahí salen los tipos, tal cual.

import { readFileSync } from 'node:fs';
import ts from 'typescript';

/** Tipos que el archivo generado importa del protocolo, dichos como los escribe quien programa. */
const PROTOCOL_TYPES = {
  RecordsQuery: "El resultado de `recordsQuery({ object, filters?, sort?, search?, fields?, limit?, relatedTo? })`. Olibia corre la consulta y pagina: las filas no pasan por la app.",
  AggregateQuery: "El resultado de `aggregateQuery({ object, filters?, groupBy?: { field, grain? }, measure: { type: 'count' | 'sum' | 'average' | 'min' | 'max', field? } })`.",
  LiteralRow: '{ id: string; [field: string]: JsonValue }',
  LiteralPoint: '{ key?: string; label: string; value: number }',
  Destination: 'Un destino dentro de Olibia. Se arma con `Destinations.record(...)`, `Destinations.appPage(slug)` o `Destinations.appSettings()`.',
  JsonValue: 'string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue }'
};

/** Uniones largas que se cuentan en una frase: la lista completa va aparte. */
const SUMMARIZED_TYPES = {
  IconName: 'Uno de los íconos del catálogo. La lista sale con `list_components` e `include_icons: true`.',
  IconColor: 'Uno de los colores de ícono del catálogo.'
};

/** La carga de cada evento, como la recibe la función de la app. */
const EVENT_PAYLOADS = {
  onClick: { receives: 'nada', signature: '() => void | Promise<void>' },
  onRowClick: {
    receives: '`{ id, values }`: el id de la fila y solo las columnas declaradas',
    signature: '(row: { id: string; values: Record<string, JsonValue> }) => void | Promise<void>'
  },
  onSubmit: {
    receives: '`{ values }`: los valores del formulario, por el nombre de cada campo',
    signature: '(event: { values: Record<string, JsonValue> }) => void | Promise<void>'
  },
  onChange: { receives: '`{ value }`: el valor nuevo del campo', signature: '(event: { value: JsonValue }) => void | Promise<void>' }
};

const docOf = (node, source) => {
  const ranges = ts.getLeadingCommentRanges(source.text, node.getFullStart()) ?? [];
  const last = ranges.at(-1);
  if (!last) return '';
  const text = source.text.slice(last.pos, last.end);
  if (!text.startsWith('/**')) return '';
  return text
    .replace(/^\/\*\*/u, '')
    .replace(/\*\/$/u, '')
    .split('\n')
    .map(line => line.replace(/^\s*\*\s?/u, '').trim())
    .filter(line => line !== '')
    .join(' ');
};

const oneLine = text => text.replace(/\s+/gu, ' ').trim();

/** Lee las interfaces y los tipos exportados del archivo generado. */
const readTypes = file => {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const interfaces = new Map();
  const aliases = new Map();
  for (const statement of source.statements) {
    if (ts.isInterfaceDeclaration(statement)) {
      const members = statement.members.flatMap(member => {
        if (!ts.isPropertySignature(member) || !member.type || !ts.isIdentifier(member.name)) return [];
        return [
          {
            name: member.name.text,
            optional: member.questionToken !== undefined,
            type: oneLine(member.type.getText(source)),
            doc: docOf(member, source)
          }
        ];
      });
      interfaces.set(statement.name.text, { doc: docOf(statement, source), members });
    } else if (ts.isTypeAliasDeclaration(statement)) {
      aliases.set(statement.name.text, { doc: docOf(statement, source), definition: oneLine(statement.type.getText(source)) });
    }
  }
  return { interfaces, aliases };
};

/** `Por defecto: \`"body"\`.` dentro del comentario de una propiedad. */
const DEFAULT_NOTE = /\s*Por defecto: `([^`]*)`\.?/u;

const propOf = (member, component) => {
  const slotNames = Object.keys(component.slots ?? {}).filter(name => name !== 'children');
  const kind = member.name === 'children' ? 'children' : slotNames.includes(member.name) ? 'slot' : component.events.includes(member.name) ? 'event' : 'prop';
  const defaultMatch = DEFAULT_NOTE.exec(member.doc);
  const description = member.doc.replace(DEFAULT_NOTE, '').trim();
  const event = kind === 'event' ? EVENT_PAYLOADS[member.name] : undefined;
  return {
    name: member.name,
    kind,
    type: event ? event.signature : member.type,
    required: !member.optional,
    ...(description ? { description } : {}),
    ...(defaultMatch ? { default: defaultMatch[1] } : {})
  };
};

/** `FormControl<InputProps<FieldNames<S, 'string'>, string> & { type?: ... }>` */
const CONTROL_TYPE = /^FormControl<InputProps<FieldNames<S, ([^>]+)>, ([A-Za-z]+)>(?: & (\{.*\}))?>$/u;

/**
 * Los controles que devuelve `useForm`, leídos de su interfaz (`FormApi`):
 * qué clase de campo del esquema acepta cada uno y qué propiedades suma a
 * `name`, `label` y `onChange`.
 */
export const readFormControls = formsFile => {
  const source = ts.createSourceFile(formsFile, readFileSync(formsFile, 'utf8'), ts.ScriptTarget.Latest, true);
  const api = source.statements.find(statement => ts.isInterfaceDeclaration(statement) && statement.name.text === 'FormApi');
  if (!api) throw new Error('No se encontró `FormApi` en el runtime: no se pueden leer los controles de un formulario');
  return api.members.flatMap(member => {
    if (!ts.isPropertySignature(member) || !member.type || !ts.isIdentifier(member.name)) return [];
    const match = CONTROL_TYPE.exec(oneLine(member.type.getText(source)));
    if (!match) return [];
    const doc = docOf(member, source);
    return [
      {
        name: member.name.text,
        fields: match[1].split('|').map(kind => kind.trim().replace(/^'|'$/gu, '')),
        value: match[2],
        ...(match[3] ? { extra: match[3] } : {}),
        ...(doc ? { about: doc } : {})
      }
    ];
  });
};

/** Los nombres de tipo que aparecen en un texto de tipo de TypeScript. */
const typeNamesIn = text => [...new Set(text.match(/\b[A-Z][A-Za-z0-9]+\b/gu) ?? [])];

export const buildCatalog = ({ componentsFile, typesFile, formsFile }) => {
  const catalog = JSON.parse(readFileSync(componentsFile, 'utf8'));
  const { interfaces, aliases } = readTypes(typesFile);
  const byType = interfaces.get('NodePropsByType');
  if (!byType) throw new Error('components.generated.ts no trae `NodePropsByType`: no se pueden leer las propiedades de los componentes');
  const propsInterfaceOf = new Map(byType.members.map(member => [member.name, member.type]));

  /** La definición de un tipo auxiliar (`StatsItem`, `TextValue`), para mostrarla junto al componente. */
  const definitionOf = name => {
    if (SUMMARIZED_TYPES[name]) return SUMMARIZED_TYPES[name];
    if (PROTOCOL_TYPES[name]) return PROTOCOL_TYPES[name];
    const item = interfaces.get(name);
    if (item) return `{ ${item.members.map(member => `${member.name}${member.optional ? '?' : ''}: ${member.type}`).join('; ')} }`;
    return aliases.get(name)?.definition;
  };

  const relatedOf = props => {
    const seen = new Map();
    const pending = props.flatMap(prop => typeNamesIn(prop.type));
    while (pending.length > 0) {
      const name = pending.shift();
      if (seen.has(name) || name === 'ReactNode' || name === 'Promise' || name === 'Record' || name === 'NodeEventHandler' || name === 'TextChildren') continue;
      const definition = definitionOf(name);
      if (definition === undefined) continue;
      seen.set(name, definition);
      // Lo que nombra una definición también se explica, salvo dentro de una frase.
      if (!SUMMARIZED_TYPES[name] && !PROTOCOL_TYPES[name]) pending.push(...typeNamesIn(definition));
    }
    return [...seen].map(([name, definition]) => ({ name, definition }));
  };

  const shortcutsOf = type =>
    Object.entries(catalog.exports ?? {})
      .filter(([, target]) => target.type === type)
      .map(([name, target]) => ({
        name,
        ...(target.from ? { from: target.from } : {}),
        ...(target.fixed ? { fixed: target.fixed } : {}),
        ...(target.about ? { about: target.about } : {})
      }));

  const components = catalog.components.map(component => {
    const interfaceName = propsInterfaceOf.get(component.type);
    const declared = interfaceName ? interfaces.get(interfaceName) : undefined;
    if (!declared) throw new Error(`No se encontraron las propiedades de \`${component.name}\` (nodo \`${component.type}\`) en components.generated.ts`);
    const props = declared.members.map(member => propOf(member, component));
    return {
      name: component.name,
      type: component.type,
      source: component.source,
      category: component.category,
      summary: component.summary,
      useWhen: component.useWhen,
      ...(component.avoid ? { avoid: component.avoid } : {}),
      placements: component.placements,
      events: component.events.map(name => ({ name, receives: EVENT_PAYLOADS[name]?.receives ?? 'la carga del evento' })),
      slots: Object.entries(component.slots ?? {}).map(([name, slot]) => ({
        name,
        accepts: slot.accepts === '*' ? ['*'] : slot.accepts,
        ...(slot.max !== undefined ? { max: slot.max } : {})
      })),
      textProp: component.textProp ?? null,
      props,
      related: relatedOf(props),
      shortcuts: shortcutsOf(component.type)
    };
  });

  /** Los nodos que no se importan: los arma `useForm`. */
  const builtByUseForm = new Set(
    Object.values(catalog.exports ?? {})
      .filter(target => target.from === 'useForm')
      .map(target => target.type)
  );
  for (const component of components) {
    if (builtByUseForm.has(component.type)) component.via = 'useForm';
  }

  return {
    hash: catalog.catalog.sha256,
    // Las reglas llevan adelante la sección de la guía de diseño de donde salen: acá no hace falta.
    designRules: catalog.designRules.map(rule => rule.replace(/^\[[^\]]+\]\s*/u, '')),
    formControls: readFormControls(formsFile),
    icons: catalog.icons,
    iconColors: catalog.iconColors,
    formats: catalog.formats,
    filterOperators: catalog.filterOperators,
    components
  };
};
