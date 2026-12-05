// Copia la plantilla de una app (`templates/default`) dentro del CLI, como un
// módulo de TypeScript. Así `olibia init` no depende de archivos sueltos: el
// CLI viaja en un solo archivo dentro del paquete `olibia`.
//
// Uso: node scripts/embed-template.mjs [--check]
//   --check  no escribe: falla si el módulo generado está desactualizado.

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const templateDir = join(here, '..', '..', '..', 'templates', 'default');
const target = join(here, '..', 'src', 'scaffold', 'template.generated.ts');

const SKIPPED = new Set(['node_modules', 'dist', '.olibia', '.turbo', '.DS_Store']);

const walk = dir =>
  readdirSync(dir, { withFileTypes: true })
    .filter(entry => !SKIPPED.has(entry.name) && !entry.name.endsWith('.olibia'))
    .flatMap(entry => (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]));

export const renderTemplateModule = () => {
  const files = existsSync(templateDir) ? walk(templateDir) : [];
  const entries = files
    .map(file => [relative(templateDir, file).split(sep).join('/'), readFileSync(file, 'utf8')])
    .sort(([a], [b]) => a.localeCompare(b));
  const body = entries.map(([path, content]) => `  ${JSON.stringify(path)}: ${JSON.stringify(content)}`).join(',\n');
  return [
    '// Generado por scripts/embed-template.mjs a partir de templates/default. No se edita a mano.',
    '',
    '/** Los archivos de la plantilla de una app, por su ruta. */',
    `export const TEMPLATE_FILES: Readonly<Record<string, string>> = {${body === '' ? '' : `\n${body}\n`}};`,
    ''
  ].join('\n');
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const next = renderTemplateModule();
  const current = existsSync(target) ? readFileSync(target, 'utf8') : null;
  if (process.argv.includes('--check')) {
    if (current !== next) {
      console.error('La plantilla dentro del CLI está desactualizada. Corre `pnpm --filter @olibia-internal/cli generate`.');
      process.exit(1);
    }
  } else if (current !== next) {
    writeFileSync(target, next);
  }
}
