// Junta los archivos de muestra de cada lugar donde puede aparecer una app.
// Es lo que devuelve `get_extension_schema`, con dos muestras por lugar:
//
//   starter   lo que crea `add_extension` (el generador de `olibia add`).
//   example   el mismo lugar en la app de ejemplo (`examples/cobranza`), con
//             los archivos propios que importa. Ese código se valida y se
//             compila con el repo, así que la muestra siempre funciona.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

/** Con qué se llama al generador para la muestra de cada lugar. */
const STARTERS = {
  'record-action': { id: 'iniciar-cobranza', label: 'Iniciar cobranza', objects: ['company'] },
  'bulk-record-action': { id: 'asignar-responsable', label: 'Asignar responsable', objects: ['deal'] },
  'record-widget': { id: 'saldo', label: 'Saldo', objects: ['company'] },
  'record-tab': { id: 'cobranza', label: 'Cobranza', objects: ['company'] },
  'object-action': { id: 'ver-cartera', label: 'Ver cartera por etapa', objects: ['deal'] },
  command: { id: 'abrir-cobranza', label: 'Abrir el resumen de cobranza' },
  page: { id: 'resumen', label: 'Resumen de cobranza' },
  settings: {}
};

const posix = path => path.split(sep).join('/');

const EXTENSIONS = ['.tsx', '.ts'];

/** El archivo al que apunta una importación relativa, si es del proyecto. */
const resolveImport = (fromFile, specifier) => {
  const base = resolve(dirname(fromFile), specifier);
  const candidates = [base, ...EXTENSIONS.map(extension => `${base}${extension}`), ...EXTENSIONS.map(extension => join(base, `index${extension}`))];
  return candidates.find(candidate => existsSync(candidate) && /\.tsx?$/u.test(candidate));
};

/** Un archivo y los archivos propios que importa, en el orden en que aparecen. */
const withLocalImports = (root, entry) => {
  const seen = [];
  const visit = file => {
    if (seen.includes(file)) return;
    seen.push(file);
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(/from\s+['"](\.[^'"]+)['"]/gu)) {
      const target = resolveImport(file, match[1]);
      if (target && !relative(root, target).startsWith('..')) visit(target);
    }
  };
  visit(entry);
  return seen.map(file => ({ path: posix(relative(root, file)), content: readFileSync(file, 'utf8') }));
};

const extensionFiles = root => {
  const base = join(root, 'src', 'app', 'extensions');
  if (!existsSync(base)) return [];
  return readdirSync(base, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap(entry => EXTENSIONS.map(extension => join(base, entry.name, `extension${extension}`)).filter(file => existsSync(file)));
};

const pageFiles = root => {
  const base = join(root, 'src', 'app', 'pages');
  if (!existsSync(base)) return [];
  return readdirSync(base, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap(entry => EXTENSIONS.map(extension => join(base, entry.name, `page${extension}`)).filter(file => existsSync(file)));
};

const exampleOf = (root, kind) => {
  if (kind === 'page') {
    const [file] = pageFiles(root);
    return file ? withLocalImports(root, file) : null;
  }
  if (kind === 'settings') {
    const schema = join(root, 'src', 'app', 'settings', 'schema.ts');
    const page = join(root, 'src', 'app', 'settings', 'page.tsx');
    if (!existsSync(schema)) return null;
    const files = [...withLocalImports(root, schema), ...(existsSync(page) ? withLocalImports(root, page) : [])];
    return files.filter((file, index) => files.findIndex(other => other.path === file.path) === index);
  }
  const file = extensionFiles(root).find(candidate => new RegExp(`type:\\s*['"]${kind}['"]`, 'u').test(readFileSync(candidate, 'utf8')));
  return file ? withLocalImports(root, file) : null;
};

/**
 * @param {object} input
 * @param {string} input.exampleDir  La app de ejemplo.
 * @param {object} input.cli         El CLI compilado: de ahí salen los tipos de lugar y el generador.
 */
export const buildExtensions = ({ exampleDir, cli }) => {
  const kinds = cli.ADD_KINDS.map(kind => {
    const starter = Object.entries(cli.scaffoldFiles({ kind, ...(STARTERS[kind] ?? {}) })).map(([path, content]) => ({ path, content }));
    const example = exampleOf(exampleDir, kind);
    if (!example) throw new Error(`La app de ejemplo (${exampleDir}) no tiene una muestra de \`${kind}\``);
    return { kind, summary: cli.describeAddKind(kind), starter, example };
  });
  return { kinds, reservedRecordTabIds: [...cli.RESERVED_RECORD_TAB_IDS] };
};
