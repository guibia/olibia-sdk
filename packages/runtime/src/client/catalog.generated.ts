// ─────────────────────────────────────────────────────────────────────────────
// ARCHIVO GENERADO. NO LO EDITES A MANO.
//
// Lo escribe `packages/sdk/scripts/generate-components.mjs` a partir de
// `catalog/native-app-manifest.json` (el catálogo de las apps nativas de
// olibia-web) y `catalog/sdk-primitives.json` (lo que agrega el SDK).
// Para regenerarlo: `corepack pnpm --filter olibia generate`.
// ─────────────────────────────────────────────────────────────────────────────

/** La huella del catálogo con el que se generó este archivo. Viaja en `ready`. */
export const CATALOG_HASH = '00674e668eb6c067014d10696f7b4aca43b135e27caf922db8e777883b5543ce';

/** La versión del esquema del catálogo. */
export const CATALOG_SCHEMA_VERSION = 1;

/** Lo que el runtime necesita saber de cada tipo de nodo para armarlo. */
export interface NodeSpec {
  /** El nombre del componente en `olibia/client`. */
  readonly component: string;
  readonly source: 'catalog' | 'sdk';
  readonly events: readonly string[];
  /** Las ranuras, en orden. `children` son los hijos directos. */
  readonly slots: readonly string[];
  /** La propiedad que recibe el texto hijo. */
  readonly textProp: string | null;
  /** Propiedades que cambian de nombre al viajar (del SDK al árbol). */
  readonly renames: Readonly<Record<string, string>>;
}

export const NODE_SPECS = {
  section: {
    component: 'Section',
    source: 'catalog',
    events: [],
    slots: ['children', 'actions'],
    textProp: null,
    renames: {}
  },
  columns: {
    component: 'Columns',
    source: 'catalog',
    events: [],
    slots: ['children'],
    textProp: null,
    renames: {}
  },
  column: {
    component: 'Column',
    source: 'catalog',
    events: [],
    slots: ['children'],
    textProp: null,
    renames: {}
  },
  tabs: {
    component: 'Tabs',
    source: 'catalog',
    events: [],
    slots: ['children'],
    textProp: null,
    renames: {}
  },
  tab: {
    component: 'Tab',
    source: 'catalog',
    events: [],
    slots: ['children'],
    textProp: null,
    renames: {}
  },
  text: {
    component: 'TextBlock',
    source: 'catalog',
    events: [],
    slots: [],
    textProp: 'content',
    renames: {}
  },
  stats: {
    component: 'Stats',
    source: 'catalog',
    events: [],
    slots: [],
    textProp: null,
    renames: {}
  },
  badge: {
    component: 'Badge',
    source: 'catalog',
    events: [],
    slots: [],
    textProp: 'label',
    renames: {}
  },
  progress: {
    component: 'Progress',
    source: 'catalog',
    events: [],
    slots: [],
    textProp: null,
    renames: {}
  },
  alert: {
    component: 'Banner',
    source: 'catalog',
    events: [],
    slots: [],
    textProp: 'message',
    renames: {}
  },
  list: {
    component: 'List',
    source: 'catalog',
    events: ['onRowClick'],
    slots: [],
    textProp: null,
    renames: {}
  },
  table: {
    component: 'Table',
    source: 'catalog',
    events: ['onRowClick'],
    slots: [],
    textProp: null,
    renames: {}
  },
  chart: {
    component: 'Chart',
    source: 'catalog',
    events: [],
    slots: [],
    textProp: null,
    renames: {}
  },
  emptyState: {
    component: 'EmptyState',
    source: 'catalog',
    events: [],
    slots: [],
    textProp: null,
    renames: {}
  },
  recordFields: {
    component: 'RecordFields',
    source: 'catalog',
    events: [],
    slots: [],
    textProp: null,
    renames: {}
  },
  relatedRecords: {
    component: 'RelatedRecords',
    source: 'catalog',
    events: [],
    slots: [],
    textProp: null,
    renames: {}
  },
  activityFeed: {
    component: 'ActivityFeed',
    source: 'catalog',
    events: [],
    slots: [],
    textProp: null,
    renames: {}
  },
  stageTracker: {
    component: 'StageTracker',
    source: 'catalog',
    events: [],
    slots: [],
    textProp: null,
    renames: {}
  },
  oliBrief: {
    component: 'OliBrief',
    source: 'catalog',
    events: [],
    slots: [],
    textProp: null,
    renames: {}
  },
  form: {
    component: 'Form',
    source: 'catalog',
    events: ['onSubmit'],
    slots: ['children'],
    textProp: null,
    renames: {}
  },
  field: {
    component: 'Field',
    source: 'catalog',
    events: ['onChange'],
    slots: [],
    textProp: null,
    renames: { name: 'key' }
  },
  button: {
    component: 'Button',
    source: 'catalog',
    events: ['onClick'],
    slots: [],
    textProp: 'label',
    renames: {}
  },
  stack: {
    component: 'Stack',
    source: 'sdk',
    events: [],
    slots: ['children'],
    textProp: null,
    renames: {}
  },
  grid: {
    component: 'Grid',
    source: 'sdk',
    events: [],
    slots: ['children'],
    textProp: null,
    renames: {}
  },
  divider: {
    component: 'Divider',
    source: 'sdk',
    events: [],
    slots: [],
    textProp: null,
    renames: {}
  },
  avatar: {
    component: 'Avatar',
    source: 'sdk',
    events: [],
    slots: [],
    textProp: null,
    renames: {}
  },
  image: {
    component: 'Image',
    source: 'sdk',
    events: [],
    slots: [],
    textProp: null,
    renames: {}
  },
  link: {
    component: 'Link',
    source: 'sdk',
    events: [],
    slots: [],
    textProp: 'label',
    renames: {}
  },
  descriptionList: {
    component: 'DescriptionList',
    source: 'sdk',
    events: [],
    slots: ['children'],
    textProp: null,
    renames: {}
  },
  descriptionItem: {
    component: 'DescriptionList.Item',
    source: 'sdk',
    events: [],
    slots: ['children'],
    textProp: 'value',
    renames: {}
  },
  loading: {
    component: 'LoadingState',
    source: 'sdk',
    events: [],
    slots: [],
    textProp: null,
    renames: {}
  }
} as const satisfies Record<string, NodeSpec>;

/** Los tipos de nodo que el SDK sabe armar. */
export type NodeType = keyof typeof NODE_SPECS;
