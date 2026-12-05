import { z } from 'zod';
import { PLACES, PLACE_KINDS } from '../content/places';
import { getExtensionFacts, getExtensionKinds } from '../data';
import type { SampleFile } from '../data/types';
import { defineTool, ToolError } from './types';

// ── Consultar un lugar ──────────────────────────────────────────────────────

const fileShape = z.object({
  path: z.string().describe('La ruta relativa a la raíz de la app.'),
  content: z.string()
});

const languageOf = (path: string): string => (path.endsWith('.tsx') ? 'tsx' : 'ts');

const renderFiles = (files: readonly SampleFile[]): string =>
  files.map(file => `\`${file.path}\`\n\n\`\`\`${languageOf(file.path)}\n${file.content.trimEnd()}\n\`\`\``).join('\n\n');

export const getExtensionSchema = defineTool({
  name: 'get_extension_schema',
  title: 'Ver un lugar de una app',
  description:
    'Devuelve cómo se escribe un lugar de una app de Olibia: una acción de registro (`record-action`), una acción masiva (`bulk-record-action`), un widget (`record-widget`), una pestaña (`record-tab`), una acción de objeto (`object-action`), un comando (`command`), una página (`page`) o los ajustes (`settings`). Dice dónde lo ve la persona, en qué archivo va, sus campos obligatorios y opcionales, qué recibe su código, sus reglas y un archivo completo de muestra. Llámala antes de escribir o cambiar un lugar.',
  group: 'lookup',
  fileSystem: false,
  readOnly: true,
  input: {
    type: z.enum(PLACE_KINDS).describe('El lugar: uno de los seis tipos de extensión, `page` o `settings`.'),
    sample: z
      .enum(['example', 'starter', 'both'])
      .default('example')
      .describe('`example`: el lugar completo en la app de ejemplo, con los archivos que importa. `starter`: lo mínimo, que es lo que crea `add_extension`. Por defecto, `example`.')
  },
  output: {
    type: z.string(),
    title: z.string(),
    appears: z.string().describe('Dónde lo ve la persona.'),
    file: z.string().describe('El archivo donde se declara.'),
    defined_with: z.string(),
    fields: z.array(z.object({ name: z.string(), type: z.string(), required: z.boolean(), description: z.string() })),
    receives: z.string().describe('Qué recibe su código.'),
    rules: z.array(z.string()),
    reserved_ids: z.array(z.string()).describe('Solo en `record-tab`: los ids que la ficha ya usa.'),
    doc_path: z.string().describe('La página que lo explica: se lee con `fetch_doc`.'),
    starter: z.array(fileShape).describe('Lo que crea `add_extension`. Vacío si no se pidió.'),
    example: z.array(fileShape).describe('El lugar en la app de ejemplo, con los archivos propios que importa. Vacío si no se pidió.'),
    next: z.string()
  },
  run: ({ type, sample }, context) => {
    const place = PLACES.find(item => item.kind === type);
    const data = getExtensionKinds().find(item => item.kind === type);
    if (!place || !data) {
      throw new ToolError('unknown_place', `Este servidor no tiene la descripción de \`${type}\`.`, `Los lugares son: ${PLACE_KINDS.join(', ')}.`);
    }
    const starter = sample === 'example' ? [] : data.starter;
    const example = sample === 'starter' ? [] : data.example;
    const reserved = type === 'record-tab' ? getExtensionFacts().reservedRecordTabIds : [];
    const create = context.toolNames.includes('add_extension')
      ? `Crea el archivo con \`add_extension\` (\`kind: "${type}"\`)`
      : `Crea el archivo con \`npx olibia add ${type}${type === 'settings' ? '' : ' <id>'}\``;
    const next = `${create}, o edita el que ya existe siguiendo la muestra. Las propiedades de cada componente que uses salen con \`get_component\`.`;

    const text = [
      `# ${place.title} (\`${place.kind}\`)`,
      [`- **Dónde aparece:** ${place.appears}`, `- **Archivo:** \`${place.file}\``, `- **Se declara con:** \`${place.define}\``, `- **Recibe:** ${place.receives}`].join('\n'),
      `## Campos\n${place.fields.map(field => `- \`${field.name}\` (\`${field.type}\`, ${field.required ? 'obligatorio' : 'opcional'}): ${field.description}`).join('\n')}`,
      `## Reglas\n${place.rules.map(rule => `- ${rule}`).join('\n')}`,
      ...(reserved.length > 0 ? [`Ids reservados de la ficha: ${reserved.map(id => `\`${id}\``).join(', ')}.`] : []),
      ...(example.length > 0 ? [`## Muestra completa (de la app de ejemplo)\n\n${renderFiles(example)}`] : []),
      ...(starter.length > 0 ? [`## Lo que crea \`add_extension\`\n\n${renderFiles(starter)}`] : [])
    ].join('\n\n');

    return {
      data: {
        type: place.kind,
        title: place.title,
        appears: place.appears,
        file: place.file,
        defined_with: place.define,
        fields: place.fields,
        receives: place.receives,
        rules: place.rules,
        reserved_ids: reserved,
        doc_path: place.docPath,
        starter,
        example,
        next
      },
      text
    };
  }
});
