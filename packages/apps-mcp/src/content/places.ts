// ── Los lugares donde puede aparecer una app ────────────────────────────────
//
// Lo que `get_extension_schema` dice de cada lugar: dónde se ve, en qué
// archivo va, qué campos lleva y qué recibe su código. Las muestras no están
// acá: salen del generador de `olibia add` y de la app de ejemplo.
//
// Dice lo mismo que los chequeos del comando (`packages/cli/src/project/discovery.ts`)
// y que el esquema del manifiesto (`packages/protocol/src/manifest.ts`).

export type PlaceKind =
  | 'record-action'
  | 'bulk-record-action'
  | 'record-widget'
  | 'record-tab'
  | 'object-action'
  | 'command'
  | 'page'
  | 'settings';

export const PLACE_KINDS = [
  'record-action',
  'bulk-record-action',
  'record-widget',
  'record-tab',
  'object-action',
  'command',
  'page',
  'settings'
] as const satisfies readonly PlaceKind[];

export interface PlaceField {
  name: string;
  type: string;
  required: boolean;
  description: string;
}

export interface Place {
  kind: PlaceKind;
  title: string;
  /** Dónde lo ve la persona. */
  appears: string;
  /** El archivo donde se declara. */
  file: string;
  /** Con qué se declara. */
  define: string;
  fields: PlaceField[];
  /** Qué recibe su código. */
  receives: string;
  rules: string[];
  docPath: string;
}

const TYPE = (value: string): PlaceField => ({
  name: 'type',
  type: `'${value}'`,
  required: true,
  description: 'El tipo de extensión. Un texto literal: el comando lo lee sin ejecutar el código.'
});

const ID: PlaceField = {
  name: 'id',
  type: 'string',
  required: true,
  description: 'Identifica la extensión. En kebab-case (minúsculas, números y guiones), hasta 64 caracteres, único en la app y literal. No cambia entre versiones.'
};

const LABEL: PlaceField = {
  name: 'label',
  type: 'string',
  required: true,
  description: 'El nombre que ve la persona, de 1 a 60 caracteres, literal. En una acción nombra su efecto («Iniciar cobranza»).'
};

const ICON: PlaceField = {
  name: 'icon',
  type: 'IconName',
  required: false,
  description: 'Un ícono del catálogo, literal. La lista sale con `list_components` e `include_icons: true`.'
};

const OBJECTS: PlaceField = {
  name: 'objects',
  type: 'string | string[]',
  required: false,
  description: "Los objetos donde aparece, por su slug (`'company'` o `['company', 'deal']`), hasta 30 y literales. Sin esto, aparece en todos."
};

const GROUP: PlaceField = {
  name: 'group',
  type: 'string',
  required: false,
  description: 'El grupo bajo el que sale en las acciones de la ficha, de 1 a 40 caracteres y literal. Las acciones con el mismo grupo salen juntas, también con las acciones personalizadas del objeto. Sin esto, va sin grupo. Solo existe en `record-action`.'
};

const ACTION_RULES: readonly string[] = [
  '`onTrigger` puede devolver una promesa: la acción termina cuando la promesa se cumple.',
  'Una acción no pinta nada por sí sola: abre un diálogo con `showDialog`, pide confirmación con `confirm` o avisa con `showToast`.',
  'Un paso que no se puede deshacer pide confirmación antes.'
];

export const PLACES: readonly Place[] = [
  {
    kind: 'record-action',
    title: 'Acción de registro',
    appears: 'En las acciones de la ficha de un registro.',
    file: 'src/app/extensions/<carpeta>/extension.tsx',
    define: 'Extensions.defineExtension',
    fields: [
      TYPE('record-action'),
      ID,
      LABEL,
      ICON,
      OBJECTS,
      GROUP,
      { name: 'onTrigger', type: '(trigger: { recordId: string; object: string; context: AppContext }) => void | Promise<void>', required: true, description: 'Corre cuando la persona elige la acción.' }
    ],
    receives: '`onTrigger({ recordId, object, context })`: el registro sobre el que corre, su objeto y quién mira.',
    rules: [
      ...ACTION_RULES,
      'Con `group`, la acción sale bajo ese nombre junto a las demás del mismo grupo. Dos nombres que solo difieren en mayúsculas, acentos o espacios son el mismo grupo: usa el nombre que el objeto ya tiene.'
    ],
    docPath: 'sdk/places/record-action'
  },
  {
    kind: 'bulk-record-action',
    title: 'Acción masiva',
    appears: 'En un listado, sobre los registros que la persona seleccionó.',
    file: 'src/app/extensions/<carpeta>/extension.tsx',
    define: 'Extensions.defineExtension',
    fields: [
      TYPE('bulk-record-action'),
      ID,
      LABEL,
      ICON,
      OBJECTS,
      { name: 'onTrigger', type: '(trigger: { recordIds: string[]; object: string; context: AppContext }) => void | Promise<void>', required: true, description: 'Corre cuando la persona elige la acción sobre su selección.' }
    ],
    receives: '`onTrigger({ recordIds, object, context })`: los ids seleccionados, su objeto y quién mira.',
    rules: [
      ...ACTION_RULES,
      'Las selecciones grandes se procesan con `runRecordBatches`, de a tandas de hasta 250 registros: una tanda que falla no corta las demás.'
    ],
    docPath: 'sdk/places/bulk-action'
  },
  {
    kind: 'record-widget',
    title: 'Widget',
    appears: 'En el Resumen de la ficha de un registro.',
    file: 'src/app/extensions/<carpeta>/extension.tsx',
    define: 'Extensions.defineExtension',
    fields: [
      TYPE('record-widget'),
      ID,
      LABEL,
      ICON,
      OBJECTS,
      { name: 'Widget', type: 'ComponentType<{ recordId: string; object: string }>', required: true, description: 'El componente que describe el widget.' }
    ],
    receives: 'El componente recibe `{ recordId, object }` como propiedades. `useRecord()` sin argumentos lee el registro abierto.',
    rules: [
      'Mide hasta 360 px de alto. No lleva secciones ni pestañas: el marco del widget ya tiene título.',
      'Solo componentes que admiten el lugar `record_widget` (lo dice `get_component`).',
      'Pocas consultas: un widget carga junto con el resto del resumen.'
    ],
    docPath: 'sdk/places/widget'
  },
  {
    kind: 'record-tab',
    title: 'Pestaña de registro',
    appears: 'Como una pestaña de la ficha de un registro.',
    file: 'src/app/extensions/<carpeta>/extension.tsx',
    define: 'Extensions.defineExtension',
    fields: [
      TYPE('record-tab'),
      { ...ID, description: `${ID.description} No puede ser uno de los ids que la ficha ya usa para sus pestañas (están en \`reserved_ids\`).` },
      LABEL,
      ICON,
      OBJECTS,
      { name: 'Tab', type: 'ComponentType<{ recordId: string; object: string }>', required: true, description: 'El componente que describe la pestaña.' }
    ],
    receives: 'El componente recibe `{ recordId, object }` como propiedades. `useRecord()` sin argumentos lee el registro abierto.',
    rules: [
      'Es una columna de secciones (`Section`) con título.',
      'Los bloques del registro (`RecordFields`, `RelatedRecords`, `ActivityFeed`, `StageTracker`, `OliBrief`) solo tienen sentido acá y en un widget.'
    ],
    docPath: 'sdk/places/record-tab'
  },
  {
    kind: 'object-action',
    title: 'Acción de objeto',
    appears: 'En el buscador, cuando la persona está en ese objeto.',
    file: 'src/app/extensions/<carpeta>/extension.tsx',
    define: 'Extensions.defineExtension',
    fields: [
      TYPE('object-action'),
      ID,
      LABEL,
      ICON,
      OBJECTS,
      { name: 'onTrigger', type: '(trigger: { object: string; context: AppContext }) => void | Promise<void>', required: true, description: 'Corre cuando la persona elige la acción.' }
    ],
    receives: '`onTrigger({ object, context })`: el objeto sobre el que corre y quién mira.',
    rules: [...ACTION_RULES],
    docPath: 'sdk/places/object-action'
  },
  {
    kind: 'command',
    title: 'Comando',
    appears: 'En el buscador, desde cualquier lugar de Olibia.',
    file: 'src/app/extensions/<carpeta>/extension.tsx',
    define: 'Extensions.defineExtension',
    fields: [
      TYPE('command'),
      ID,
      LABEL,
      ICON,
      { name: 'onTrigger', type: '(trigger: { context: AppContext }) => void | Promise<void>', required: true, description: 'Corre cuando la persona elige el comando.' }
    ],
    receives: '`onTrigger({ context })`: quién mira.',
    rules: [...ACTION_RULES, 'Un comando no lleva `objects`: ponerlo es un error al compilar.'],
    docPath: 'sdk/places/command'
  },
  {
    kind: 'page',
    title: 'Página',
    appears: 'En la pantalla Apps.',
    file: 'src/app/pages/<slug>/page.tsx',
    define: 'Extensions.definePage',
    fields: [
      { name: 'name', type: 'string', required: true, description: 'El nombre que ve la persona en el menú, de 1 a 60 caracteres, literal.' },
      ICON,
      { name: 'variant', type: "'full' | 'centered'", required: false, description: 'El ancho de la página: toda la pantalla o una columna centrada. Literal.' },
      { name: 'Page', type: 'ComponentType', required: true, description: 'El componente que describe la página. No recibe propiedades.' }
    ],
    receives: 'El componente no recibe propiedades. `useAppContext()` dice quién mira.',
    rules: [
      'El slug es el nombre de la carpeta, en kebab-case: es la última parte de su dirección. No es una propiedad.',
      'Las páginas no se anidan: cada una es una carpeta directa de `src/app/pages`.',
      'Una página es una columna de secciones. Para ir a otra: `navigate(Destinations.appPage(slug))`.'
    ],
    docPath: 'sdk/places/page'
  },
  {
    kind: 'settings',
    title: 'Ajustes',
    appears: 'En los ajustes de la app. Quien administra el espacio los edita y todos los leen.',
    file: 'src/app/settings/schema.ts y src/app/settings/page.tsx',
    define: 'Settings.defineWorkspaceSchema y Settings.defineWorkspacePage',
    fields: [
      {
        name: '<ajuste>',
        type: 'Settings.string() | Settings.number() | Settings.boolean()',
        required: true,
        description: 'Cada clave del esquema es un ajuste. El nombre va en minúsculas, con números y guion bajo, hasta 64 caracteres. Se escriben uno por uno, sin `...`.'
      }
    ],
    receives:
      'La página recibe los controles de `Settings.useForm(schema)` de `olibia/client` (`Form`, `TextInput`, `NumberInput`, `Toggle`, `Checkbox`, `Combobox`, `RadioGroup`, `UserCombobox`). En el resto de la app, `Settings.useSettings(schema)` lee los valores.',
    rules: [
      'El `Settings` de `olibia` declara (`defineWorkspaceSchema`, `defineWorkspacePage`); el de `olibia/client` usa (`useSettings`, `useForm`). Son dos objetos distintos.',
      'Todo ajuste vale `null` hasta que alguien lo define.',
      'En la página de ajustes cada cambio se guarda solo: no hay botón.',
      'La página es opcional, pero no puede existir sin el esquema.'
    ],
    docPath: 'sdk/places/settings'
  }
];
