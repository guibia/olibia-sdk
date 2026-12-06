import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { EXTENSION_TYPES, type ExtensionType } from '@olibia-internal/protocol';
import { generateRegisterTypes } from '../build/entry';
import { CliError, EXIT } from '../issues';
import { KEBAB_CASE, OBJECT_KEY, RESERVED_RECORD_TAB_IDS, discoverProject } from '../project/discovery';
import {
  EXTENSIONS_DIR,
  PAGES_DIR,
  REGISTER_TYPES_FILE,
  SETTINGS_PAGE_FILE,
  SETTINGS_SCHEMA_FILE,
  WORK_DIR
} from '../project/paths';
import { loadTypeScript } from '../project/typescript';

// ── `olibia add`: agregar una pieza al proyecto ─────────────────────────────
//
// Crea la carpeta y el archivo de una extensión, de una página o de los
// ajustes, ya con la forma que el CLI descubre. Es el mismo generador que usa
// el MCP Olibia: Creador de Apps (`add_extension`).

export type AddKind = ExtensionType | 'page' | 'settings';

export const ADD_KINDS: readonly AddKind[] = [...EXTENSION_TYPES, 'page', 'settings'];

export interface AddOptions {
  kind: AddKind;
  /** El id de la extensión o el slug de la página. Los ajustes no llevan. */
  id?: string | undefined;
  /** El nombre que ve la persona. Por defecto sale del id. */
  label?: string | undefined;
  /** Los objetos donde aparece una extensión. Sin esto, en todos. */
  objects?: readonly string[] | undefined;
}

export interface AddResult {
  kind: AddKind;
  id: string | null;
  /** Los archivos creados, relativos a la raíz del proyecto. */
  files: string[];
}

const MAX_ID_LENGTH = 64;
const MAX_LABEL_LENGTH = 60;

const KIND_SUMMARY: Readonly<Record<AddKind, string>> = {
  'record-action': 'una acción en la ficha de un registro',
  'bulk-record-action': 'una acción sobre los registros seleccionados de un listado',
  'record-widget': 'un widget en el resumen de la ficha',
  'record-tab': 'una pestaña en la ficha',
  'object-action': 'una acción sobre un objeto entero, en el buscador',
  command: 'un comando general del buscador',
  page: 'una página en la pantalla Apps',
  settings: 'los ajustes de la app, por espacio'
};

/** Qué agrega cada tipo, para la ayuda del comando. */
export const describeAddKind = (kind: AddKind): string => KIND_SUMMARY[kind];

const usage = (message: string): CliError => new CliError('invalid_arguments', message, EXIT.usage);

/** `iniciar-cobranza` pasa a «Iniciar cobranza». */
export const labelFromId = (id: string): string => {
  const words = id.split('-').join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

const text = (value: string): string => `'${value.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;

const objectsLine = (objects: readonly string[] | undefined): string =>
  objects && objects.length > 0 ? `  objects: [${objects.map(text).join(', ')}],\n` : '';

const extensionSource = (type: ExtensionType, id: string, label: string, objects: readonly string[] | undefined): string => {
  const head = `  type: ${text(type)},\n  id: ${text(id)},\n  label: ${text(label)},\n${objectsLine(objects)}`;
  switch (type) {
    case 'record-action':
      return `import { Extensions } from 'olibia';
import { showToast } from 'olibia/client';

// Una acción de la ficha. \`onTrigger\` corre cuando la persona la elige.
export default Extensions.defineExtension({
${head}  onTrigger: async ({ recordId, object }) => {
    // \`recordId\` y \`object\` dicen sobre qué registro corre la acción.
    await showToast({ title: ${text(label)}, text: \`Listo en el registro \${recordId} (\${object}).\`, variant: 'success' });
  }
});
`;
    case 'bulk-record-action':
      return `import { Extensions } from 'olibia';
import { runRecordBatches, showToast } from 'olibia/client';

// Una acción sobre los registros seleccionados en un listado.
export default Extensions.defineExtension({
${head}  onTrigger: async ({ recordIds }) => {
    // Las selecciones grandes se procesan de a tandas de hasta 250 registros.
    const summary = await runRecordBatches(recordIds, async batch => {
      // Procesa esta tanda: \`batch\` trae los ids.
      void batch;
    });
    await showToast({
      title: ${text(label)},
      text: \`\${summary.succeeded} de \${summary.total} registros procesados.\`,
      variant: summary.failed > 0 ? 'warning' : 'success'
    });
  }
});
`;
    case 'object-action':
      return `import { Extensions } from 'olibia';
import { showToast } from 'olibia/client';

// Una acción sobre un objeto entero. Aparece en el buscador.
export default Extensions.defineExtension({
${head}  onTrigger: async ({ object }) => {
    await showToast({ title: ${text(label)}, text: \`Listo en \${object}.\`, variant: 'success' });
  }
});
`;
    case 'command':
      return `import { Extensions } from 'olibia';
import { showToast } from 'olibia/client';

// Un comando general del buscador.
export default Extensions.defineExtension({
${head}  onTrigger: async () => {
    await showToast({ title: ${text(label)}, variant: 'success' });
  }
});
`;
    case 'record-widget':
      return `import { Extensions } from 'olibia';
import { RecordFields } from 'olibia/client';

// Un widget del resumen de la ficha: hasta 360 px de alto, sin secciones ni pestañas.
const Widget = () => <RecordFields fields={['name']} editable={false} />;

export default Extensions.defineExtension({
${head}  Widget
});
`;
    case 'record-tab':
      return `import { Extensions } from 'olibia';
import { RecordFields, Section } from 'olibia/client';

// Una pestaña de la ficha: una columna de secciones.
const Tab = () => (
  <Section title=${JSON.stringify(label)}>
    <RecordFields fields={['name']} />
  </Section>
);

export default Extensions.defineExtension({
${head}  Tab
});
`;
  }
};

const pageSource = (name: string): string => `import { Extensions } from 'olibia';
import { Section, Typography } from 'olibia/client';

// Una página de la app. Su dirección termina con el nombre de esta carpeta.
const Page = () => (
  <Section title=${JSON.stringify(name)}>
    <Typography.Body>Reemplaza este texto por el contenido de la página.</Typography.Body>
  </Section>
);

export default Extensions.definePage({
  name: ${text(name)},
  Page
});
`;

const SETTINGS_SCHEMA_SOURCE = `import { Settings } from 'olibia';

// Los ajustes de la app, por espacio. Quien administra los edita; todos los leen.
// Todo vale \`null\` hasta que alguien lo define.
export default Settings.defineWorkspaceSchema({
  notify_owner: Settings.boolean()
});
`;

const SETTINGS_PAGE_SOURCE = `import { Settings } from 'olibia';
import { Section, Settings as AppSettings } from 'olibia/client';
import schema from './schema';

// La página de ajustes. Cada cambio se guarda solo: no hay botón.
const Page = () => {
  const { Form, Toggle } = AppSettings.useForm(schema);
  return (
    <Section title="Avisos">
      <Form>
        <Toggle name="notify_owner" label="Avisar al responsable" />
      </Form>
    </Section>
  );
};

export default Settings.defineWorkspacePage(schema, Page);
`;

const checkObjects = (kind: AddKind, objects: readonly string[] | undefined): void => {
  if (!objects || objects.length === 0) return;
  if (kind === 'command' || kind === 'page' || kind === 'settings') {
    throw usage('`--objects` solo aplica a las extensiones que viven en un objeto: acciones, widgets y pestañas.');
  }
  const invalid = objects.find(key => key.length > MAX_ID_LENGTH || !OBJECT_KEY.test(key));
  if (invalid !== undefined) {
    throw usage(`\`${invalid}\` no es el slug de un objeto. Van en minúsculas, como \`company\` o \`deal\`.`);
  }
};

const checkId = (kind: AddKind, id: string | undefined): string => {
  const what = kind === 'page' ? 'El slug de la página' : 'El id de la extensión';
  if (!id) throw usage(`Falta el ${kind === 'page' ? 'slug de la página' : 'id de la extensión'}: \`olibia add ${kind} <${kind === 'page' ? 'slug' : 'id'}>\`.`);
  if (id.length > MAX_ID_LENGTH || !KEBAB_CASE.test(id)) {
    throw usage(`${what} va en kebab-case: minúsculas, números y guiones, como \`iniciar-cobranza\`.`);
  }
  if (kind === 'record-tab' && RESERVED_RECORD_TAB_IDS.includes(id)) {
    throw usage(`Una pestaña no puede llamarse \`${id}\`: la ficha ya usa ese id. Los reservados son: ${RESERVED_RECORD_TAB_IDS.join(', ')}.`);
  }
  return id;
};

const checkLabel = (label: string | undefined, id: string): string => {
  const value = (label ?? labelFromId(id)).trim();
  if (value === '' || value.length > MAX_LABEL_LENGTH) {
    throw usage(`El nombre que ve la persona tiene de 1 a ${MAX_LABEL_LENGTH} caracteres.`);
  }
  return value;
};

/** Los archivos que crea `olibia add`, por su ruta relativa. No toca el disco. */
export const scaffoldFiles = (options: AddOptions): Record<string, string> => {
  const { kind } = options;
  if (!ADD_KINDS.includes(kind)) {
    throw usage(`\`${String(kind)}\` no es un tipo. Los tipos son: ${ADD_KINDS.join(', ')}.`);
  }
  checkObjects(kind, options.objects);
  if (kind === 'settings') {
    if (options.id) throw usage('Los ajustes no llevan id: `olibia add settings`.');
    return { [SETTINGS_SCHEMA_FILE]: SETTINGS_SCHEMA_SOURCE, [SETTINGS_PAGE_FILE]: SETTINGS_PAGE_SOURCE };
  }
  const id = checkId(kind, options.id);
  const label = checkLabel(options.label, id);
  if (kind === 'page') return { [`${PAGES_DIR}/${id}/page.tsx`]: pageSource(label) };
  return { [`${EXTENSIONS_DIR}/${id}/extension.tsx`]: extensionSource(kind, id, label, options.objects) };
};

/** Agrega una extensión, una página o los ajustes a un proyecto. Falla si ya existe. */
export const addToProject = (rootDir: string, options: AddOptions): AddResult => {
  const root = resolve(rootDir);
  const files = scaffoldFiles(options);
  for (const file of Object.keys(files)) {
    if (existsSync(join(root, file))) {
      throw new CliError('already_exists', `\`${file}\` ya existe. Elige otro ${options.kind === 'page' ? 'slug' : 'id'} o edita ese archivo.`);
    }
  }

  const tsApi = loadTypeScript(root);
  if (options.kind !== 'page' && options.kind !== 'settings') {
    const taken = discoverProject(tsApi, root).extensions.find(extension => extension.id === options.id);
    if (taken) {
      throw new CliError('duplicate_extension_id', `El id \`${taken.id}\` ya lo usa \`${taken.file}\`. Cada extensión necesita un id único.`);
    }
  }

  for (const [file, content] of Object.entries(files)) {
    const path = join(root, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }

  // Los tipos generados ya conocen la página o la pestaña nueva.
  try {
    mkdirSync(join(root, WORK_DIR), { recursive: true });
    writeFileSync(join(root, WORK_DIR, '.gitignore'), '*\n');
    writeFileSync(join(root, REGISTER_TYPES_FILE), generateRegisterTypes(discoverProject(tsApi, root)));
  } catch {
    // Sin permiso de escritura no hay tipos generados: se regeneran al compilar.
  }

  return { kind: options.kind, id: options.kind === 'settings' ? null : (options.id ?? null), files: Object.keys(files) };
};
