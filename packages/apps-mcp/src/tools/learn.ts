import { z } from 'zod';
import { ALSO, BUILD_WAYS, HOW_TO_CHOOSE } from '../content/build-ways';
import { buildLearnPack } from '../content/learn';
import { GROUP_TITLES } from '../content/tool-guide';
import { defineTool, LEARN_TOOL } from './types';

// ── Aprender ────────────────────────────────────────────────────────────────

export const learnOlibiaApps = defineTool({
  name: LEARN_TOOL,
  title: 'Aprender a construir apps de Olibia',
  description:
    'Llama a esta herramienta PRIMERO, una vez por sesión, antes de escribir código de una app de Olibia o de responder cómo se hace algo con el SDK `olibia`. Devuelve el paquete de instrucciones: la arquitectura en diez líneas, las reglas del código del cliente y del servidor, las carpetas, el ciclo de trabajo y la lista de herramientas en el orden en que se usan. No respondas de memoria sobre el SDK: sus reglas no son las de una app web común (no hay DOM, CSS ni red).',
  group: 'learn',
  fileSystem: false,
  readOnly: true,
  skipReminder: true,
  input: {},
  output: {
    version: z.string().describe('La versión del paquete `olibia` de estas instrucciones.'),
    instructions: z.string().describe('El paquete de instrucciones, en Markdown.'),
    tools: z
      .array(
        z.object({
          name: z.string(),
          step: z.string().describe('El paso del ciclo: Aprender, Consultar, Crear, Validar, Empaquetar o Avisar.'),
          when: z.string().describe('Cuándo usarla.')
        })
      )
      .describe('Las herramientas de este servidor, en el orden en que se usan.'),
    next: z.string()
  },
  run: (_args, context) => {
    const pack = buildLearnPack({ version: context.version, toolNames: context.toolNames });
    context.session.learned = true;
    return {
      data: {
        version: context.version,
        instructions: pack.markdown,
        tools: pack.tools.map(tool => ({ name: tool.name, step: GROUP_TITLES[tool.group], when: tool.when })),
        next: 'Llama a `get_build_ways` para confirmar que una app del SDK es la forma más simple de resolver lo que la persona necesita. Después consulta lo que vayas a usar (`list_components`, `get_extension_schema`) antes de escribir.'
      },
      text: pack.markdown
    };
  }
});

const wayShape = z.object({
  key: z.string(),
  name: z.string(),
  needs_code: z.boolean(),
  what: z.string(),
  appears: z.string().describe('Dónde aparece dentro de Olibia.'),
  use_when: z.string(),
  not_for: z.string(),
  built_by: z.string(),
  doc_path: z.string().describe('La página que la explica: se lee con `fetch_doc`.')
});

export const getBuildWays = defineTool({
  name: 'get_build_ways',
  title: 'Las formas de construir sobre Olibia',
  description:
    'Devuelve las cinco formas de construir sobre Olibia (acción personalizada, tabla de relación, webview, app con Oli y app del SDK), de la más simple a la que más trabajo pide, con qué resuelve cada una, dónde aparece y cuándo no sirve. Llámala antes de proponer una app: si una forma sin código cubre lo que la persona necesita, recomiéndasela en vez de escribir código.',
  group: 'learn',
  fileSystem: false,
  readOnly: true,
  input: {},
  output: {
    ways: z.array(wayShape).describe('De la más simple a la que más trabajo pide.'),
    how_to_choose: z.array(z.string()).describe('En orden: la primera regla que se cumple es la respuesta.'),
    also: z.array(z.string()),
    next: z.string()
  },
  run: () => {
    const ways = BUILD_WAYS.map(way => ({
      key: way.key,
      name: way.name,
      needs_code: way.code,
      what: way.what,
      appears: way.appears,
      use_when: way.useWhen,
      not_for: way.notFor,
      built_by: way.builtBy,
      doc_path: way.docPath
    }));
    const next =
      'Dile a la persona cuál es la forma más simple que cubre lo que necesita. Si es una sin código, explícale dónde se configura (su página se lee con `fetch_doc`) y no escribas una app. Si hace falta una app del SDK, sigue con `list_components` y `get_extension_schema`.';
    const text = [
      '# Formas de construir sobre Olibia',
      'De la más simple a la que más trabajo pide. Recomienda la primera que cubre lo que la persona necesita.',
      ...BUILD_WAYS.map((way, index) =>
        [
          `## ${index + 1}. ${way.name} (${way.code ? 'con código' : 'sin código'})`,
          way.what,
          `- **Dónde aparece:** ${way.appears}`,
          `- **Úsala cuando:** ${way.useWhen}`,
          `- **No sirve para:** ${way.notFor}`,
          `- **Quién la arma:** ${way.builtBy}`,
          `- **Página:** \`${way.docPath}\``
        ].join('\n')
      ),
      '## Cómo elegir',
      HOW_TO_CHOOSE.map((rule, index) => `${index + 1}. ${rule}`).join('\n'),
      '## Además',
      ALSO.map(item => `- ${item}`).join('\n')
    ].join('\n\n');
    return { data: { ways, how_to_choose: [...HOW_TO_CHOOSE], also: [...ALSO], next }, text };
  }
});
