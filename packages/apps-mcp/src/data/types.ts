// La forma de los datos que escribe `scripts/gen-data.mjs` en
// `src/data/generated/`. Si cambia el generador, cambia este archivo con él.

// ── Documentación ───────────────────────────────────────────────────────────

export interface DocPage {
  /** La ruta de la página en el sitio, sin la barra inicial: `sdk/places/record-tab`. */
  path: string;
  title: string;
  /** El resumen de una frase que va bajo el título. */
  description: string;
  /** El grupo del menú: «SDK», «API», «Apps sin código». */
  section: string;
  /** La página todavía no está escrita: solo dice qué va a cubrir. */
  pending?: true;
  /** En la referencia de la API, el nombre de su grupo de operaciones. */
  reference?: string;
  /** Los títulos de la página (`##` y `###`). */
  headings: string[];
  /** El contenido, en Markdown, sin el título ni el resumen. */
  markdown: string;
}

// ── Catálogo de componentes ─────────────────────────────────────────────────

export interface ComponentProp {
  name: string;
  /** `prop`: una propiedad. `event`: una función. `children` y `slot`: lo que va adentro. */
  kind: 'prop' | 'event' | 'children' | 'slot';
  /** El tipo de TypeScript, como lo ve quien escribe la app. */
  type: string;
  required: boolean;
  description?: string;
  default?: string;
}

export interface ComponentShortcut {
  /** `Typography.Title`, `StatusBadge`, `TextInput`. */
  name: string;
  /** De dónde sale, si no se importa: `useForm`. */
  from?: string;
  /** Las propiedades que el atajo ya trae puestas. */
  fixed?: Record<string, unknown>;
  about?: string;
}

export interface CatalogComponent {
  /** El nombre con el que se importa de `olibia/client`: `Section`, `DescriptionList.Item`. */
  name: string;
  /** El tipo de nodo que arma: `section`. */
  type: string;
  /** `catalog`: del catálogo de las apps nativas. `sdk`: una primitiva que suma el SDK. */
  source: string;
  category: string;
  summary: string;
  useWhen: string;
  avoid?: string;
  /** En qué lugares se puede usar: `page`, `record_tab`, `record_widget`. */
  placements: string[];
  events: { name: string; receives: string }[];
  slots: { name: string; accepts: string[]; max?: number }[];
  /** La propiedad a la que pasa el texto hijo, si lo acepta. */
  textProp: string | null;
  props: ComponentProp[];
  /** Los tipos que nombran sus propiedades, con su definición. */
  related: { name: string; definition: string }[];
  shortcuts: ComponentShortcut[];
  /** El nodo no se importa: lo arma `useForm`. */
  via?: string;
}

export interface FormControl {
  name: string;
  /** Las clases de campo del esquema que acepta: `string`, `number`, `property`. */
  fields: string[];
  /** El tipo del valor que maneja. */
  value: string;
  /** Las propiedades que suma a `name`, `label` y `onChange`. */
  extra?: string;
  about?: string;
}

export interface CatalogIndex {
  /** La huella del catálogo con el que se generaron estos datos. */
  hash: string;
  designRules: string[];
  formControls: FormControl[];
  icons: string[];
  iconColors: string[];
  formats: string[];
  filterOperators: string[];
}

// ── API ─────────────────────────────────────────────────────────────────────

/** Un esquema del contrato, tal como viene (JSON Schema), con sus referencias sin expandir. */
export type ApiSchema = { readonly [key: string]: unknown };

export interface ApiParameter {
  name: string;
  in: 'path' | 'query' | 'header' | 'cookie';
  type: string;
  required: boolean;
  description: string;
  format?: string;
  enum?: string[];
  default?: string;
  example?: string;
}

export interface ApiError {
  status: string;
  code?: string;
  description: string;
}

export interface ApiAuth {
  /** `token`: llave o token con alcances. `session`: solo la sesión de una persona. `public`: sin token. */
  mode: 'token' | 'session' | 'public';
  /** Cada elemento es una forma de cumplir: los alcances de adentro van todos juntos. */
  scopes: string[][];
  /** Lo que el rol tiene que poder, en una frase. */
  role?: string;
}

export interface ApiBody {
  required: boolean;
  contentType: string;
  description?: string;
  schema?: ApiSchema;
  example?: unknown;
}

export interface ApiResponse {
  status: string;
  description: string;
  contentType?: string;
  schema?: ApiSchema;
  example?: unknown;
}

export interface ApiOperation {
  id: string;
  /** `webhook`: no la llamas; Olibia la manda a la URL de una suscripción. */
  kind: 'operation' | 'webhook';
  method: string;
  path: string;
  /** El grupo al que pertenece, como parte de una ruta: `records`. */
  tag: string;
  summary: string;
  description: string;
  beta?: true;
  deprecated?: true;
  auth: ApiAuth;
  /** Un número es una posición en `sharedParams`. */
  params: (ApiParameter | number)[];
  body?: ApiBody;
  /** Las respuestas de éxito. */
  responses: ApiResponse[];
  /** Un número es una posición en `sharedErrors`. */
  errors: (ApiError | number)[];
}

export interface ApiTag {
  slug: string;
  name: string;
  title: string;
  description: string;
}

export interface ApiIndex {
  info: { title: string; version: string };
  /** La dirección base, sin el prefijo de versión. */
  server: string;
  tags: ApiTag[];
  scopes: { name: string; description: string }[];
  eventTypes: { name: string; description?: string }[];
  sharedParams: ApiParameter[];
  sharedErrors: ApiError[];
}

// ── Acciones ────────────────────────────────────────────────────────────────

export interface ActionEntry {
  /** `dominio.recurso.verbo`, como `crm.record.move_stage`. */
  key: string;
  description: string;
  risk: 'read' | 'write' | 'destructive' | 'admin';
  requiresConfirmation: boolean;
}

// ── Lugares ─────────────────────────────────────────────────────────────────

export interface SampleFile {
  /** La ruta relativa a la raíz de la app. */
  path: string;
  content: string;
}

export interface ExtensionKindData {
  kind: string;
  /** Qué agrega, en una frase. Es la de `olibia add --help`. */
  summary: string;
  /** Lo que crea `add_extension`. */
  starter: SampleFile[];
  /** El mismo lugar en la app de ejemplo, con los archivos propios que importa. */
  example: SampleFile[];
}

export interface ExtensionFacts {
  /** Ids que la ficha ya usa para sus propias pestañas. */
  reservedRecordTabIds: string[];
}

// ── Con qué se generó ───────────────────────────────────────────────────────

export interface DataMeta {
  /** La versión del paquete `olibia` de la que salieron los datos. */
  sdkVersion: string;
  sources: {
    contract: { file: string; sha256: string };
    catalog: { file: string; sha256: string };
  };
  counts: {
    pages: number;
    pendingPages: number;
    components: number;
    operations: number;
    schemas: number;
    actions: number;
    places: number;
  };
}
