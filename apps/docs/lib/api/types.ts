/**
 * La forma de los datos que escribe `scripts/gen-api` en `lib/api/generated/`.
 * Si cambia el generador, cambia este archivo con él.
 */

/** Un campo del árbol de un esquema. */
export interface SchemaNode {
  /** Nombre de la propiedad. La raíz no tiene. */
  name?: string;
  /** El tipo ya escrito: `string`, `object`, `array de Record`, `uno de`. */
  type: string;
  /** El nombre del esquema del contrato del que sale, si sale de uno. */
  ref?: string;
  required?: boolean;
  description?: string;
  format?: string;
  nullable?: boolean;
  enum?: string[];
  const?: string;
  default?: string;
  constraints?: string[];
  readOnly?: boolean;
  writeOnly?: boolean;
  /** Las propiedades de un objeto, o las de los elementos de una lista. */
  children?: SchemaNode[];
  /** Las formas posibles, cuando es una de varias. */
  variants?: { label: string; node: SchemaNode }[];
  /** El esquema ya aparece más arriba en el árbol: no se repite. */
  recursive?: boolean;
  /** Hay más niveles en el contrato de los que se muestran. */
  truncated?: boolean;
  /** Admite otros campos además de los listados. */
  open?: boolean;
  /** La propiedad representa una clave cualquiera de un mapa. */
  mapKey?: boolean;
}

export interface ApiParameter {
  name: string;
  type: string;
  required: boolean;
  description: string;
  format?: string;
  enum?: string[];
  default?: string;
  example?: string;
}

export interface ApiExample {
  /** El rótulo de la pestaña: `curl`, `200`. */
  label: string;
  caption?: string;
  lang: 'bash' | 'json' | 'http';
  code: string;
  /** El contrato no trae ejemplo: se armó a partir del esquema. */
  generated?: boolean;
}

export interface ApiAuth {
  /** `token`: llave o token con alcances. `session`: solo la sesión de una persona. `public`: sin token. */
  mode: 'token' | 'session' | 'public';
  /** Cada elemento es una forma de cumplir: los alcances de adentro van todos juntos. */
  alternatives: string[][];
  /** Lo que el rol tiene que poder, ya en una frase. */
  role?: string;
}

export interface ApiOperation {
  id: string;
  /** `webhook`: no la llamas tú; Olibia la manda a tu URL. */
  kind: 'operation' | 'webhook';
  method: string;
  path: string;
  summary: string;
  description: string;
  beta: boolean;
  deprecated?: boolean;
  auth: ApiAuth;
  parameters: { path: ApiParameter[]; query: ApiParameter[]; header: ApiParameter[] };
  requestBody?: { required: boolean; contentType: string; description?: string; schema?: SchemaNode };
  /** La respuesta principal: el primer estado de éxito con cuerpo. */
  response?: { status: string; description: string; contentType?: string; schema?: SchemaNode };
  otherResponses: { status: string; description: string }[];
  errors: { status: string; code?: string; description: string }[];
  examples: { request: ApiExample[]; response: ApiExample[] };
}

export interface ApiOperationSummary {
  id: string;
  method: string;
  path: string;
  summary: string;
  beta?: boolean;
}

export interface ApiTagData {
  slug: string;
  title: string;
  operations: ApiOperation[];
}

export interface ApiIndex {
  source: { file: string; sha256: string };
  info: { title: string; version: string };
  server: string;
  scopes: { name: string; description: string }[];
  tags: { slug: string; name: string; title: string; description: string; operations: ApiOperationSummary[] }[];
  events?: { slug: string; types: string[]; operations: ApiOperationSummary[] };
}
