import { z } from 'zod';
import { COMPONENT_SAMPLES } from '../content/component-samples';
import { getCatalogComponents, getCatalogIndex } from '../data';
import type { CatalogComponent, FormControl } from '../data/types';
import { normalize } from '../lib/search';
import { defineTool, ToolError } from './types';

// ── Consultar el catálogo de componentes ────────────────────────────────────

const PLACES = ['page', 'record_tab', 'record_widget'] as const;

const PLACE_NAMES: Readonly<Record<string, string>> = {
  page: 'página',
  record_tab: 'pestaña de registro',
  record_widget: 'widget'
};

/**
 * Con qué se trae un componente al código, por el nombre con el que se pidió
 * (`Typography.Title` se importa como `Typography`). Los nodos de un
 * formulario no se importan: los arma `useForm`.
 */
const importOf = (component: CatalogComponent, askedAs: string = component.name): string | null =>
  component.via ? null : `import { ${askedAs.split('.')[0] ?? askedAs} } from 'olibia/client';`;

const nameOfType = (type: string): string => {
  if (type === '*') return 'cualquier componente';
  return getCatalogComponents().find(component => component.type === type)?.name ?? type;
};

interface Resolved {
  component: CatalogComponent;
  /** El atajo por el que se pidió, si no fue por el nombre del componente. */
  shortcut?: string;
  /** El control de `useForm` por el que se pidió. */
  control?: FormControl;
}

/** Busca por nombre de componente, por tipo de nodo, por atajo o por control de formulario. Sin distinguir mayúsculas. */
const resolveComponent = (name: string): Resolved | null => {
  const wanted = normalize(name.trim());
  const components = getCatalogComponents();
  const direct = components.find(component => normalize(component.name) === wanted || normalize(component.type) === wanted);
  if (direct) return { component: direct };
  const control = getCatalogIndex().formControls.find(item => normalize(item.name) === wanted);
  for (const component of components) {
    const shortcut = component.shortcuts.find(item => normalize(item.name) === wanted);
    if (shortcut) return { component, shortcut: shortcut.name, ...(control ? { control } : {}) };
  }
  return null;
};

const allNames = (): string[] => {
  const components = getCatalogComponents();
  return [...components.map(component => component.name), ...components.flatMap(component => component.shortcuts.map(shortcut => shortcut.name))];
};

export const listComponents = defineTool({
  name: 'list_components',
  title: 'Listar los componentes',
  description:
    'Lista los componentes con los que una app de Olibia describe su interfaz (los de `olibia/client`), con el propósito de cada uno y los lugares donde se puede usar. Trae también los atajos (`Typography.Title`, `StatusBadge`), los controles de formulario que devuelve `useForm`, las reglas de diseño y, si se piden, los íconos. Úsala antes de armar una pantalla: en una app de Olibia no hay HTML ni CSS, solo estos componentes. Para las propiedades de uno, `get_component`.',
  group: 'lookup',
  fileSystem: false,
  readOnly: true,
  input: {
    place: z.enum(PLACES).optional().describe('Solo los que se pueden usar en ese lugar: `page`, `record_tab` o `record_widget`.'),
    category: z.string().max(40).optional().describe('Solo los de una categoría (están en `categories`).'),
    include_icons: z.boolean().default(false).describe('Trae además los nombres de los íconos y sus colores. Por defecto, no.')
  },
  output: {
    components: z.array(
      z.object({
        name: z.string().describe('El nombre con el que se importa de `olibia/client`.'),
        node_type: z.string(),
        category: z.string(),
        summary: z.string(),
        places: z.array(z.string()),
        from_use_form: z.boolean().describe('No se importa: lo arma `useForm`.')
      })
    ),
    shortcuts: z.array(z.object({ name: z.string(), component: z.string(), note: z.string().nullable() })).describe('Otros nombres que arman el mismo componente.'),
    form_controls: z
      .array(z.object({ name: z.string(), fields: z.array(z.string()), extra_props: z.string().nullable() }))
      .describe('Los controles que devuelve `useForm`. `fields` son las clases de campo del esquema (`Forms.string()`, `Forms.number()`) que acepta cada uno.'),
    categories: z.array(z.string()),
    design_rules: z.array(z.string()).describe('Las reglas de diseño que Olibia revisa. Vienen del catálogo, en inglés.'),
    value_formats: z.array(z.string()).describe('Los valores de `format`.'),
    filter_operators: z.array(z.string()).describe('Los operadores de los filtros de una consulta.'),
    icons: z.array(z.string()).optional(),
    icon_colors: z.array(z.string()).optional(),
    next: z.string()
  },
  run: ({ place, category, include_icons: includeIcons }) => {
    const catalog = getCatalogIndex();
    const all = getCatalogComponents();
    const wantedCategory = category === undefined ? undefined : normalize(category);
    const selected = all.filter(
      component =>
        (place === undefined || component.placements.includes(place)) &&
        (wantedCategory === undefined || normalize(component.category) === wantedCategory)
    );
    const names = new Set(selected.map(component => component.name));
    const components = selected.map(component => ({
      name: component.name,
      node_type: component.type,
      category: component.category,
      summary: component.summary,
      places: component.placements,
      from_use_form: component.via === 'useForm'
    }));
    const shortcuts = selected.flatMap(component =>
      component.shortcuts
        .filter(shortcut => shortcut.from === undefined)
        .map(shortcut => ({ name: shortcut.name, component: component.name, note: shortcut.about ?? null }))
    );
    const formControls = names.has('Field')
      ? catalog.formControls.map(control => ({ name: control.name, fields: control.fields, extra_props: control.extra ?? null }))
      : [];
    const categories = [...new Set(all.map(component => component.category))];
    const next = 'Antes de usar un componente, pide sus propiedades y una muestra con `get_component`. Usa solo estos componentes: no hay HTML ni CSS.';

    const byCategory = categories
      .map(name => ({ name, items: components.filter(component => component.category === name) }))
      .filter(group => group.items.length > 0);
    const text = [
      `${components.length} componentes${place ? ` para ${PLACE_NAMES[place] ?? place}` : ''}. Se importan de \`olibia/client\`.`,
      ...byCategory.map(group =>
        [`## ${group.name}`, ...group.items.map(item => `- \`${item.name}\`${item.from_use_form ? ' (lo arma `useForm`)' : ''}: ${item.summary}`)].join('\n')
      ),
      ...(shortcuts.length > 0 ? [`## Atajos\n${shortcuts.map(shortcut => `- \`${shortcut.name}\`: arma un \`${shortcut.component}\``).join('\n')}`] : []),
      ...(formControls.length > 0
        ? [
            `## Controles de \`useForm\`\n${formControls
              .map(control => `- \`${control.name}\`: para campos ${control.fields.map(field => `\`Forms.${field}()\``).join(' o ')}${control.extra_props ? `. Suma \`${control.extra_props}\`` : ''}`)
              .join('\n')}`
          ]
        : []),
      `## Reglas de diseño\n${catalog.designRules.map(rule => `- ${rule}`).join('\n')}`,
      `Formatos de valor: ${catalog.formats.map(format => `\`${format}\``).join(', ')}.`,
      `Operadores de filtro: ${catalog.filterOperators.map(operator => `\`${operator}\``).join(', ')}.`,
      ...(includeIcons ? [`## Íconos\n${catalog.icons.join(', ')}`, `Colores de ícono: ${catalog.iconColors.join(', ')}.`] : [])
    ].join('\n\n');

    return {
      data: {
        components,
        shortcuts,
        form_controls: formControls,
        categories,
        design_rules: catalog.designRules,
        value_formats: catalog.formats,
        filter_operators: catalog.filterOperators,
        ...(includeIcons ? { icons: catalog.icons, icon_colors: catalog.iconColors } : {}),
        next
      },
      text
    };
  }
});

const propShape = z.object({
  name: z.string(),
  type: z.string().describe('El tipo de TypeScript.'),
  required: z.boolean(),
  description: z.string().nullable(),
  default: z.string().nullable()
});

export const getComponent = defineTool({
  name: 'get_component',
  title: 'Ver un componente',
  description:
    'Devuelve todo lo que hace falta para usar un componente de `olibia/client`: para qué sirve, cuándo evitarlo, en qué lugares se puede usar, sus propiedades con el tipo de TypeScript, sus eventos y lo que reciben, qué hijos acepta y una muestra completa con sus imports. Acepta el nombre del componente (`Table`), un atajo (`Typography.Title`) o un control de formulario (`TextInput`). Llámala antes de usar un componente: no adivines sus propiedades.',
  group: 'lookup',
  fileSystem: false,
  readOnly: true,
  input: {
    name: z.string().min(1).max(60).describe('El nombre del componente, como `Table`, `Section`, `Typography.Title` o `TextInput`.')
  },
  output: {
    name: z.string(),
    node_type: z.string(),
    import: z.string().nullable().describe('La línea de importación. `null` si no se importa porque lo arma `useForm`.'),
    category: z.string(),
    summary: z.string(),
    use_when: z.string(),
    avoid: z.string().nullable(),
    places: z.array(z.string()).describe('Dónde se puede usar: `page`, `record_tab`, `record_widget`.'),
    props: z.array(propShape),
    events: z.array(z.object({ name: z.string(), signature: z.string(), receives: z.string() })),
    children: z
      .array(z.object({ slot: z.string(), accepts: z.array(z.string()), max: z.number().nullable() }))
      .describe('Qué componentes acepta adentro, por ranura. `children` son los hijos directos; cualquier otra ranura se pasa como una propiedad con su nombre (`actions={...}`).'),
    text_child: z.string().nullable().describe('La propiedad a la que pasa el texto hijo, si lo acepta.'),
    types: z.array(z.object({ name: z.string(), definition: z.string() })).describe('Los tipos que nombran sus propiedades.'),
    shortcuts: z.array(z.string()).describe('Otros nombres que arman este componente.'),
    notes: z.array(z.string()),
    sample: z.string().describe('Un módulo completo de muestra, en TSX.'),
    next: z.string()
  },
  run: ({ name }) => {
    const resolved = resolveComponent(name);
    if (!resolved) {
      const close = allNames()
        .filter(candidate => normalize(candidate).includes(normalize(name.trim())) || normalize(name.trim()).includes(normalize(candidate)))
        .slice(0, 6);
      throw new ToolError(
        'component_not_found',
        `No hay un componente \`${name}\` en el catálogo de Olibia.`,
        close.length > 0
          ? `¿Quisiste decir ${close.map(candidate => `\`${candidate}\``).join(', ')}? La lista completa sale con \`list_components\`.`
          : 'Mira la lista con `list_components`. En una app de Olibia no hay HTML: si buscabas una etiqueta, elige el componente que cumple esa función.'
      );
    }
    const { component, shortcut, control } = resolved;
    const sample = COMPONENT_SAMPLES[component.type];
    if (sample === undefined) {
      throw new ToolError(
        'sample_missing',
        `El componente \`${component.name}\` existe, pero este servidor todavía no trae su muestra.`,
        'Usa sus propiedades de `olibia/client` (TypeScript las revisa) y valida con `olibia validate`.'
      );
    }

    const used = shortcut ? component.shortcuts.find(item => item.name === shortcut) : undefined;
    const notes: string[] = [];
    if (shortcut && !control) {
      const fixed = used?.fixed
        ? ` con ${Object.entries(used.fixed)
            .map(([key, value]) => `\`${key}: ${JSON.stringify(value)}\``)
            .join(', ')} ya puesto`
        : '';
      notes.push(`\`${shortcut}\` es un atajo de \`${component.name}\`${fixed}.${used?.about ? ` ${used.about}` : ''}`);
    }
    if (component.via === 'useForm') {
      notes.push('No se importa: lo arma `useForm(schema)` de `olibia/client`. Las propiedades de abajo son las del nodo; los controles que usa quien programa son los de `useForm`.');
      notes.push('Todo control de `useForm` lleva `name` (un campo del esquema, de la clase que el control acepta: se revisa al compilar), `label` y, si hace falta, `onChange`.');
    }
    if (control) {
      notes.push(
        `\`${control.name}\` sale de \`useForm\`. Acepta campos ${control.fields.map(field => `\`Forms.${field}()\``).join(' o ')} y maneja un valor \`${control.value}\`.${control.extra ? ` Además de \`name\`, \`label\` y \`onChange\`, lleva \`${control.extra}\`.` : ''}${control.about ? ` ${control.about}` : ''}`
      );
    }
    if (!component.placements.includes('record_widget')) notes.push('No se puede usar en un widget.');
    if (!component.placements.includes('page')) notes.push('Solo tiene sentido dentro de un registro: en una pestaña o en un widget.');

    const props = component.props
      .filter(prop => prop.kind === 'prop')
      .map(prop => ({ name: prop.name, type: prop.type, required: prop.required, description: prop.description ?? null, default: prop.default ?? null }));
    const events = component.props
      .filter(prop => prop.kind === 'event')
      .map(prop => ({ name: prop.name, signature: prop.type, receives: component.events.find(event => event.name === prop.name)?.receives ?? '' }));
    const children = component.slots.map(slot => ({ slot: slot.name, accepts: slot.accepts.map(nameOfType), max: slot.max ?? null }));
    const shown = control?.name ?? shortcut ?? component.name;
    const importLine = importOf(component, shown);
    const next =
      'Escribe el componente con estas propiedades y sus tipos. Cuando termines la pantalla, valida la app (`validate_app`, o `npx olibia validate --json`): una propiedad que no existe es un error de tipos.';

    const text = [
      `# ${shown}${shown === component.name ? '' : ` (${component.name})`}`,
      importLine ? `\`${importLine}\`` : 'No se importa: sale de `useForm(schema)`.',
      component.summary,
      [
        `- **Cuándo usarlo:** ${component.useWhen}`,
        ...(component.avoid ? [`- **Evitar:** ${component.avoid}`] : []),
        `- **Lugares:** ${component.placements.map(place => PLACE_NAMES[place] ?? place).join(', ')}`,
        ...notes.map(note => `- ${note}`)
      ].join('\n'),
      `## Propiedades\n${
        props.length > 0
          ? props
              .map(
                prop =>
                  `- \`${prop.name}\` (\`${prop.type}\`${prop.required ? ', obligatoria' : ''})${prop.description ? `: ${prop.description}` : ''}${prop.default ? ` Por defecto: \`${prop.default}\`.` : ''}`
              )
              .join('\n')
          : 'No lleva propiedades.'
      }`,
      ...(events.length > 0 ? [`## Eventos\n${events.map(event => `- \`${event.name}\`: recibe ${event.receives}. \`${event.signature}\``).join('\n')}`] : []),
      ...(children.length > 0 || component.textProp
        ? [
            `## Hijos\n${[
              ...children.map(
                slot =>
                  `- ${slot.slot === 'children' ? 'Hijos' : `Ranura \`${slot.slot}\` (va como propiedad: \`${slot.slot}={...}\`)`}: ${slot.accepts.map(item => `\`${item}\``).join(', ')}${slot.max ? `. Máximo ${slot.max}` : ''}`
              ),
              ...(component.textProp ? [`- El texto hijo pasa a \`${component.textProp}\`.`] : [])
            ].join('\n')}`
          ]
        : []),
      ...(component.related.length > 0 ? [`## Tipos\n${component.related.map(type => `- \`${type.name}\`: ${type.definition.startsWith('{') || type.definition.includes(' | ') ? `\`${type.definition}\`` : type.definition}`).join('\n')}`] : []),
      `## Muestra\n\`\`\`tsx\n${sample.trimEnd()}\n\`\`\``
    ].join('\n\n');

    return {
      data: {
        name: shown,
        node_type: component.type,
        import: importLine,
        category: component.category,
        summary: component.summary,
        use_when: component.useWhen,
        avoid: component.avoid ?? null,
        places: component.placements,
        props,
        events,
        children,
        text_child: component.textProp,
        types: component.related,
        shortcuts: component.shortcuts.map(item => item.name),
        notes,
        sample,
        next
      },
      text
    };
  }
});
