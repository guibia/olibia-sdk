import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { EXTENSION_TYPES, type ExtensionType } from '@olibia-internal/protocol';
import type ts from 'typescript';
import { issueOf, type Issue, type IssueCode } from '../issues';
import {
  EXTENSIONS_DIR,
  EXTENSION_FILES,
  PAGES_DIR,
  PAGE_FILES,
  SETTINGS_PAGE_FILE,
  SETTINGS_SCHEMA_FILE,
  SOURCE_DIR,
  isDirectory,
  isFile,
  isServerFile,
  relativeFile,
  serverFunctionName,
  walkFiles
} from './paths';
import { createStaticReader, type StaticReader } from './static';
import type { TypeScript } from './typescript';

// ── Descubrir los lugares de una app por sus carpetas ───────────────────────
//
// `src/app/extensions/<carpeta>/extension.tsx` → una extensión
// `src/app/pages/<slug>/page.tsx`              → una página
// `src/app/settings/{schema.ts,page.tsx}`      → los ajustes
// `src/**/*.server.ts`                         → una función de servidor
//
// De cada archivo se leen solo valores fijos (`type`, `id`, `label`, `icon`,
// `objects`, `group`, `name`, `variant`): nada se ejecuta. Por eso tienen que
// estar escritos como literales.

export type SettingKind = 'string' | 'number' | 'boolean';

export interface DiscoveredExtension {
  type: ExtensionType;
  id: string;
  label: string;
  icon?: string;
  objects?: string[];
  /** Solo en `record-action`: el grupo bajo el que sale en las acciones de la ficha. */
  group?: string;
  file: string;
  line: number;
}

export interface DiscoveredPage {
  /** El nombre de su carpeta. */
  slug: string;
  name: string;
  icon?: string;
  variant?: 'full' | 'centered';
  file: string;
  line: number;
}

export interface DiscoveredSettings {
  schemaFile: string;
  pageFile: string | null;
  fields: Record<string, SettingKind>;
}

export interface DiscoveredServerFunction {
  /** Su ruta desde `src/`, sin `.server.ts`. */
  name: string;
  file: string;
}

export interface Discovery {
  extensions: DiscoveredExtension[];
  pages: DiscoveredPage[];
  settings: DiscoveredSettings | null;
  serverFunctions: DiscoveredServerFunction[];
  issues: Issue[];
}

export interface DiscoveryOptions {
  /** Los íconos del catálogo. Con esto, un ícono que no existe es un error. */
  icons?: ReadonlySet<string>;
  /** La app usa la API por su cuenta (`appToken`): puede no tener ningún lugar. */
  appToken?: boolean;
}

/** Ids que la ficha ya usa para sus propias pestañas. */
export const RESERVED_RECORD_TAB_IDS: readonly string[] = [
  'overview',
  'activity',
  'notes',
  'tasks',
  'emails',
  'files',
  'meetings',
  'calls',
  'whatsapp',
  'details'
];

export const MAX_EXTENSIONS = 50;
export const MAX_PAGES = 20;
/** Extensiones y páginas juntas: el tope de lugares por app que pone Olibia. */
export const MAX_SURFACES = 50;
export const MAX_SERVER_FUNCTIONS = 100;
const MAX_SERVER_FUNCTION_NAME = 200;
const MAX_ID_LENGTH = 64;
const MAX_LABEL_LENGTH = 60;
const MAX_ICON_LENGTH = 40;
const MAX_OBJECTS = 30;
const MAX_GROUP_LENGTH = 40;

export const KEBAB_CASE = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
export const OBJECT_KEY = /^[a-z][a-z0-9_]*$/;

const SETTING_KINDS: readonly SettingKind[] = ['string', 'number', 'boolean'];

interface FileContext {
  reader: StaticReader;
  file: string;
  issues: Issue[];
  tsApi: TypeScript;
  options: DiscoveryOptions;
}

const fail = (context: FileContext, code: IssueCode, message: string, node?: ts.Node): void => {
  context.issues.push(issueOf(code, message, context.file, node ? context.reader.lineOf(node) : 1));
};

const openFile = (
  tsApi: TypeScript,
  root: string,
  path: string,
  issues: Issue[],
  options: DiscoveryOptions
): FileContext => ({
  reader: createStaticReader(tsApi, path, readFileSync(path, 'utf8')),
  file: relativeFile(root, path),
  issues,
  tsApi,
  options
});

/** El objeto que recibe `Algo.metodo({ ... })` en el `export default` de un archivo. */
const definitionOf = (
  context: FileContext,
  method: string,
  example: string
): { call: ts.CallExpression; object: ts.ObjectLiteralExpression } | null => {
  const { reader } = context;
  const exported = reader.defaultExport();
  if (!exported) {
    fail(context, 'missing_default_export', `Falta la exportación por defecto. Tiene que ser \`export default ${example}\`.`);
    return null;
  }
  const call = reader.callOf(exported, method);
  if (!call) {
    fail(
      context,
      'invalid_default_export',
      `La exportación por defecto tiene que ser \`${example}\`, escrita en este archivo.`,
      exported
    );
    return null;
  }
  const [first] = call.arguments;
  const object = first ? reader.objectOf(first) : null;
  if (!object) {
    fail(
      context,
      'non_literal_value',
      `\`${method}\` tiene que recibir el objeto escrito ahí mismo, no una variable: el CLI lo lee sin ejecutar el código.`,
      first ?? call
    );
    return null;
  }
  return { call, object };
};

interface TextField {
  value: string;
  node: ts.Expression;
}

/**
 * Lee una propiedad de texto. `undefined` si no está; `null` si está pero no
 * se pudo leer (ya dejó el problema anotado).
 */
const readText = (
  context: FileContext,
  object: ts.ObjectLiteralExpression,
  key: string,
  required: boolean
): TextField | null | undefined => {
  const { reader } = context;
  const node = reader.propertiesOf(object).get(key);
  if (!node) {
    if (required) {
      const hint = reader.hasSpread(object) ? ' Escríbelo directo en el objeto, no dentro de un `...`.' : '';
      fail(context, 'missing_field', `Falta \`${key}\`.${hint}`, object);
      return null;
    }
    return undefined;
  }
  const value = reader.stringOf(node);
  if (value === null) {
    fail(
      context,
      'non_literal_value',
      `\`${key}\` tiene que ser un texto literal, como \`${key}: 'valor'\`. El CLI lo lee sin ejecutar el código, así que no puede ser una variable ni una expresión.`,
      node
    );
    return null;
  }
  return { value, node };
};

const readIcon = (context: FileContext, object: ts.ObjectLiteralExpression): string | null | undefined => {
  const icon = readText(context, object, 'icon', false);
  if (!icon) return icon;
  if (icon.value === '' || icon.value.length > MAX_ICON_LENGTH) {
    fail(context, 'invalid_icon', `\`icon\` es el nombre de un ícono del catálogo, de hasta ${MAX_ICON_LENGTH} caracteres.`, icon.node);
    return null;
  }
  if (context.options.icons && !context.options.icons.has(icon.value)) {
    fail(
      context,
      'unknown_icon',
      `El ícono \`${icon.value}\` no existe en el catálogo de Olibia. La lista completa está en \`olibia/components.json\`.`,
      icon.node
    );
    return null;
  }
  return icon.value;
};

const readLabel = (
  context: FileContext,
  object: ts.ObjectLiteralExpression,
  key: 'label' | 'name'
): string | null => {
  const label = readText(context, object, key, true);
  if (!label) return null;
  const text = label.value.trim();
  if (text === '' || text.length > MAX_LABEL_LENGTH) {
    fail(context, 'invalid_label', `\`${key}\` es el nombre que ve la persona: un texto de 1 a ${MAX_LABEL_LENGTH} caracteres.`, label.node);
    return null;
  }
  return text;
};

const readObjects = (
  context: FileContext,
  object: ts.ObjectLiteralExpression,
  type: ExtensionType
): string[] | null | undefined => {
  const { reader } = context;
  const node = reader.propertiesOf(object).get('objects');
  if (!node) return undefined;
  if (type === 'command') {
    fail(context, 'command_has_no_objects', 'Un comando no lleva `objects`: aparece en el buscador, no en un objeto.', node);
    return null;
  }
  const single = reader.stringOf(node);
  const list = reader.arrayOf(node);
  const values: string[] = [];
  if (single !== null) {
    values.push(single);
  } else if (list) {
    for (const element of list.elements) {
      const value = reader.stringOf(element);
      if (value === null) {
        fail(context, 'non_literal_value', '`objects` lleva textos literales, como `objects: [\'company\']`.', element);
        return null;
      }
      values.push(value);
    }
  } else {
    fail(
      context,
      'non_literal_value',
      '`objects` tiene que ser un texto o una lista de textos literales, como `objects: [\'company\']`.',
      node
    );
    return null;
  }
  const unique = [...new Set(values)];
  if (unique.length === 0 || unique.length > MAX_OBJECTS || unique.some(key => key.length > MAX_ID_LENGTH || !OBJECT_KEY.test(key))) {
    fail(
      context,
      'invalid_objects',
      `\`objects\` lleva de 1 a ${MAX_OBJECTS} slugs de objetos, en minúsculas, como \`company\` o \`deal\`. Sin \`objects\`, la extensión aparece en todos.`,
      node
    );
    return null;
  }
  return unique;
};

/**
 * El grupo de una acción de registro, sin espacios sobrantes. `undefined` si
 * no lo declara; `null` si está mal (ya dejó el problema anotado).
 */
const readGroup = (
  context: FileContext,
  object: ts.ObjectLiteralExpression,
  type: ExtensionType
): string | null | undefined => {
  const group = readText(context, object, 'group', false);
  if (!group) return group;
  if (type !== 'record-action') {
    fail(
      context,
      'invalid_group',
      'Solo una acción de registro (`record-action`) lleva `group`: es el grupo bajo el que sale en las acciones de la ficha. Quítalo de esta extensión.',
      group.node
    );
    return null;
  }
  const text = group.value.trim().replace(/\s+/g, ' ');
  if (text === '' || text.length > MAX_GROUP_LENGTH) {
    fail(
      context,
      'invalid_group',
      `\`group\` es el nombre del grupo que ve la persona: un texto de 1 a ${MAX_GROUP_LENGTH} caracteres. Sin \`group\`, la acción sale sin grupo.`,
      group.node
    );
    return null;
  }
  return text;
};

const readExtension = (context: FileContext): DiscoveredExtension | null => {
  const definition = definitionOf(context, 'defineExtension', 'Extensions.defineExtension({ type, id, label, ... })');
  if (!definition) return null;
  const { object } = definition;

  const typeField = readText(context, object, 'type', true);
  const idField = readText(context, object, 'id', true);
  const label = readLabel(context, object, 'label');
  const icon = readIcon(context, object);

  let type: ExtensionType | null = null;
  if (typeField) {
    if ((EXTENSION_TYPES as readonly string[]).includes(typeField.value)) {
      type = typeField.value as ExtensionType;
    } else {
      fail(
        context,
        'invalid_extension_type',
        `\`type\` vale \`${typeField.value}\` y tiene que ser uno de: ${EXTENSION_TYPES.join(', ')}.`,
        typeField.node
      );
    }
  }

  let id: string | null = null;
  if (idField) {
    if (idField.value.length > MAX_ID_LENGTH || !KEBAB_CASE.test(idField.value)) {
      fail(
        context,
        'invalid_extension_id',
        `El \`id\` \`${idField.value}\` no sirve: va en kebab-case (minúsculas, números y guiones, como \`iniciar-cobranza\`) y tiene hasta ${MAX_ID_LENGTH} caracteres.`,
        idField.node
      );
    } else if (type === 'record-tab' && RESERVED_RECORD_TAB_IDS.includes(idField.value)) {
      fail(
        context,
        'reserved_record_tab_id',
        `Una pestaña no puede tener el id \`${idField.value}\`: la ficha ya lo usa para una pestaña propia. Los reservados son: ${RESERVED_RECORD_TAB_IDS.join(', ')}.`,
        idField.node
      );
    } else {
      id = idField.value;
    }
  }

  const objects = type ? readObjects(context, object, type) : undefined;
  const group = type ? readGroup(context, object, type) : undefined;
  if (!type || !id || !label || icon === null || objects === null || group === null) return null;
  return {
    type,
    id,
    label,
    ...(icon ? { icon } : {}),
    ...(objects ? { objects } : {}),
    ...(group ? { group } : {}),
    file: context.file,
    line: context.reader.lineOf(idField?.node ?? object)
  };
};

const readPage = (context: FileContext, slug: string): DiscoveredPage | null => {
  const definition = definitionOf(context, 'definePage', 'Extensions.definePage({ name, Page })');
  if (!definition) return null;
  const { object } = definition;
  const name = readLabel(context, object, 'name');
  const icon = readIcon(context, object);
  const variantField = readText(context, object, 'variant', false);
  let variant: 'full' | 'centered' | undefined;
  if (variantField) {
    if (variantField.value === 'full' || variantField.value === 'centered') variant = variantField.value;
    else {
      fail(context, 'invalid_page_variant', '`variant` es `full` o `centered`.', variantField.node);
      return null;
    }
  }
  if (!name || icon === null || variantField === null) return null;
  return {
    slug,
    name,
    ...(icon ? { icon } : {}),
    ...(variant ? { variant } : {}),
    file: context.file,
    line: context.reader.lineOf(object)
  };
};

const readSettingsSchema = (context: FileContext): Record<string, SettingKind> | null => {
  const { reader } = context;
  const definition = definitionOf(
    context,
    'defineWorkspaceSchema',
    'Settings.defineWorkspaceSchema({ ajuste: Settings.string() })'
  );
  if (!definition) return null;
  const fields: Record<string, SettingKind> = {};
  let ok = true;
  if (reader.hasSpread(definition.object)) {
    fail(context, 'invalid_settings_schema', 'Los ajustes se escriben uno por uno, sin `...`: el CLI los lee sin ejecutar el código.', definition.object);
    ok = false;
  }
  for (const [key, node] of reader.propertiesOf(definition.object)) {
    if (key.length > MAX_ID_LENGTH || !OBJECT_KEY.test(key)) {
      fail(context, 'invalid_settings_schema', `El ajuste \`${key}\`: el nombre va en minúsculas, con números y guion bajo.`, node);
      ok = false;
      continue;
    }
    const kind = SETTING_KINDS.find(candidate => reader.callOf(node, candidate) !== null);
    if (!kind) {
      fail(
        context,
        'invalid_settings_schema',
        `El ajuste \`${key}\` se declara con \`Settings.string()\`, \`Settings.number()\` o \`Settings.boolean()\`.`,
        node
      );
      ok = false;
      continue;
    }
    fields[key] = kind;
  }
  return ok ? fields : null;
};

/** Los archivos `extension.tsx` bajo `src/app/extensions`, a cualquier profundidad. */
const findExtensionFiles = (root: string, issues: Issue[]): string[] => {
  const base = join(root, EXTENSIONS_DIR);
  const files = walkFiles(base).filter(file => (EXTENSION_FILES as readonly string[]).includes(basename(file)));
  const byFolder = new Map<string, string[]>();
  for (const file of files) {
    const folder = dirname(file);
    byFolder.set(folder, [...(byFolder.get(folder) ?? []), file]);
  }
  const found: string[] = [];
  for (const [folder, group] of byFolder) {
    const [first] = group;
    if (!first) continue;
    if (folder === base) {
      issues.push(
        issueOf(
          'extension_outside_folder',
          `Cada extensión va en su carpeta: mueve este archivo a \`${EXTENSIONS_DIR}/<nombre>/extension.tsx\`.`,
          relativeFile(root, first),
          1
        )
      );
      continue;
    }
    if (group.length > 1) {
      issues.push(
        issueOf(
          'duplicate_extension_file',
          'Esta carpeta tiene `extension.ts` y `extension.tsx`. Deja uno solo: hay una extensión por carpeta.',
          relativeFile(root, first),
          1
        )
      );
      continue;
    }
    found.push(first);
  }
  return found;
};

interface PageFile {
  slug: string;
  path: string;
}

/** Las páginas: una carpeta por página, directamente bajo `src/app/pages`. No se anidan. */
const findPageFiles = (root: string, issues: Issue[]): PageFile[] => {
  const base = join(root, PAGES_DIR);
  if (!isDirectory(base)) return [];
  const pages: PageFile[] = [];
  const isPageFile = (file: string): boolean => (PAGE_FILES as readonly string[]).includes(basename(file));

  for (const file of walkFiles(base).filter(isPageFile)) {
    const rel = relativeFile(base, file);
    const depth = rel.split('/').length;
    if (depth === 1) {
      issues.push(
        issueOf(
          'page_outside_folder',
          `Cada página va en su carpeta: mueve este archivo a \`${PAGES_DIR}/<slug>/page.tsx\`. El nombre de la carpeta es la última parte de su dirección.`,
          relativeFile(root, file),
          1
        )
      );
    } else if (depth > 2) {
      issues.push(
        issueOf(
          'nested_page',
          `Las páginas no se anidan: \`${rel}\` tiene que quedar directamente en \`${PAGES_DIR}/<slug>/page.tsx\`.`,
          relativeFile(root, file),
          1
        )
      );
    }
  }

  for (const entry of readdirSync(base, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isDirectory()) continue;
    const candidates = PAGE_FILES.map(name => join(base, entry.name, name)).filter(isFile);
    const [first] = candidates;
    if (!first) continue;
    if (candidates.length > 1) {
      issues.push(
        issueOf('duplicate_page_file', 'Esta carpeta tiene `page.ts` y `page.tsx`. Deja uno solo.', relativeFile(root, first), 1)
      );
      continue;
    }
    if (entry.name.length > MAX_ID_LENGTH || !KEBAB_CASE.test(entry.name)) {
      issues.push(
        issueOf(
          'invalid_page_slug',
          `La carpeta \`${entry.name}\` es la dirección de la página y tiene que ir en kebab-case: minúsculas, números y guiones, como \`resumen-mensual\`.`,
          relativeFile(root, first),
          1
        )
      );
      continue;
    }
    pages.push({ slug: entry.name, path: first });
  }
  return pages;
};

const discoverSettings = (
  tsApi: TypeScript,
  root: string,
  issues: Issue[],
  options: DiscoveryOptions
): DiscoveredSettings | null => {
  const schemaPath = join(root, SETTINGS_SCHEMA_FILE);
  const pagePath = join(root, SETTINGS_PAGE_FILE);
  const hasSchema = isFile(schemaPath);
  const hasPage = isFile(pagePath);
  if (!hasSchema) {
    if (hasPage) {
      issues.push(
        issueOf(
          'settings_page_without_schema',
          `La página de ajustes necesita su esquema: crea \`${SETTINGS_SCHEMA_FILE}\` con \`Settings.defineWorkspaceSchema({ ... })\`.`,
          SETTINGS_PAGE_FILE,
          1
        )
      );
    }
    return null;
  }
  const fields = readSettingsSchema(openFile(tsApi, root, schemaPath, issues, options));
  if (hasPage) {
    const page = openFile(tsApi, root, pagePath, issues, options);
    const exported = page.reader.defaultExport();
    if (!exported || !page.reader.callOf(exported, 'defineWorkspacePage')) {
      fail(
        page,
        'invalid_default_export',
        'La exportación por defecto tiene que ser `Settings.defineWorkspacePage(schema, Page)`.',
        exported ?? undefined
      );
    }
  }
  if (!fields) return null;
  return { schemaFile: SETTINGS_SCHEMA_FILE, pageFile: hasPage ? SETTINGS_PAGE_FILE : null, fields };
};

const discoverServerFunctions = (tsApi: TypeScript, root: string, issues: Issue[]): DiscoveredServerFunction[] => {
  const functions: DiscoveredServerFunction[] = [];
  for (const path of walkFiles(join(root, SOURCE_DIR)).filter(isServerFile)) {
    const file = relativeFile(root, path);
    const name = serverFunctionName(root, path);
    if (!name) continue;
    if (name.length > MAX_SERVER_FUNCTION_NAME) {
      issues.push(issueOf('server_function_name_too_long', `La ruta de esta función de servidor pasa de ${MAX_SERVER_FUNCTION_NAME} caracteres. Acorta el nombre o muévela más cerca de \`src/\`.`, file, 1));
      continue;
    }
    const reader = createStaticReader(tsApi, path, readFileSync(path, 'utf8'));
    if (!reader.hasDefaultExport()) {
      issues.push(
        issueOf(
          'server_missing_default_export',
          'Un archivo `*.server.ts` exporta por defecto una función asíncrona: `export default async function nombre(...) { ... }`.',
          file,
          1
        )
      );
      continue;
    }
    functions.push({ name, file });
  }
  return functions;
};

/** Todo lo que la app declara, leído de sus carpetas. No ejecuta código. */
export const discoverProject = (tsApi: TypeScript, root: string, options: DiscoveryOptions = {}): Discovery => {
  const issues: Issue[] = [];

  const extensions: DiscoveredExtension[] = [];
  const seen = new Map<string, DiscoveredExtension>();
  for (const path of findExtensionFiles(root, issues)) {
    const extension = readExtension(openFile(tsApi, root, path, issues, options));
    if (!extension) continue;
    const previous = seen.get(extension.id);
    if (previous) {
      issues.push(
        issueOf(
          'duplicate_extension_id',
          `El id \`${extension.id}\` ya lo usa \`${previous.file}\`. Cada extensión necesita un id único dentro de la app.`,
          extension.file,
          extension.line
        )
      );
      continue;
    }
    seen.set(extension.id, extension);
    extensions.push(extension);
  }

  const pages: DiscoveredPage[] = [];
  for (const { slug, path } of findPageFiles(root, issues)) {
    const page = readPage(openFile(tsApi, root, path, issues, options), slug);
    if (page) pages.push(page);
  }

  const settings = discoverSettings(tsApi, root, issues, options);
  const serverFunctions = discoverServerFunctions(tsApi, root, issues);

  if (extensions.length > MAX_EXTENSIONS) {
    issues.push(issueOf('too_many_extensions', `La app tiene ${extensions.length} extensiones y el tope es ${MAX_EXTENSIONS}.`));
  }
  if (pages.length > MAX_PAGES) {
    issues.push(issueOf('too_many_pages', `La app tiene ${pages.length} páginas y el tope es ${MAX_PAGES}.`));
  }
  if (extensions.length + pages.length > MAX_SURFACES) {
    issues.push(
      issueOf(
        'too_many_surfaces',
        `La app tiene ${extensions.length + pages.length} lugares entre extensiones y páginas, y el tope es ${MAX_SURFACES}.`
      )
    );
  }
  if (serverFunctions.length > MAX_SERVER_FUNCTIONS) {
    issues.push(
      issueOf('too_many_server_functions', `La app tiene ${serverFunctions.length} funciones de servidor y el tope es ${MAX_SERVER_FUNCTIONS}.`)
    );
  }
  // Solo se avisa que la app está vacía si no hay otro error que lo explique.
  // Una app que usa la API por su cuenta (`appToken`) puede no tener lugares.
  if (extensions.length === 0 && pages.length === 0 && issues.length === 0 && options.appToken !== true) {
    issues.push(
      issueOf(
        'app_has_no_surfaces',
        existsSync(join(root, SOURCE_DIR))
          ? 'La app no tiene ninguna página ni extensión. Agrega una con `olibia add page <slug>` o `olibia add record-action <id>`. Si la app solo usa la API desde su servidor, declara `appToken: true` en `olibia.config.ts`.'
          : 'No se encontró la carpeta `src/`. ¿Estás en la raíz de una app de Olibia? Una app que solo usa la API declara `appToken: true` en `olibia.config.ts`.'
      )
    );
  }

  return { extensions, pages, settings, serverFunctions, issues };
};
