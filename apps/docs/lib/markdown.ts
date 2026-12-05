import { getApiIndex, getApiTag } from '@/lib/api/data';
import { operationsToMarkdown } from '@/lib/api/markdown';
import { site } from '@/lib/site';
import type { DocsPage } from '@/lib/source';

/**
 * Pasa el MDX de una página a Markdown plano, para los agentes y para
 * «Copiar página». Las piezas propias del sitio se traducen a su forma más
 * cercana en Markdown; lo que está dentro de un bloque de código no se toca.
 */
export function mdxToMarkdown(source: string): string {
  const body = source.replace(/^---\n[\s\S]*?\n---\n/, '');
  // Los bloques de código quedan en las posiciones impares y pasan intactos.
  const segments = body.split(/(^```[\s\S]*?^```[ \t]*$)/m);
  return segments
    .map((segment, index) => (index % 2 === 1 ? segment : convertBlocks(segment)))
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function attribute(attributes: string, name: string): string | undefined {
  return new RegExp(`${name}="([^"]*)"`).exec(attributes)?.[1];
}

/** Una nota queda como cita. */
function quote(content: string): string {
  return content
    .split('\n')
    .map((line) => `> ${line}`.trimEnd())
    .join('\n');
}

function convertBlocks(text: string): string {
  return (
    text
      // La imagen de portada queda como imagen; una figura dibujada, como su descripción.
      .replace(/<Hero\b([^>]*?)(?:\/>|>[\s\S]*?<\/Hero>)/g, (_match, attributes: string) => {
        const src = attribute(attributes, 'src');
        const alt = attribute(attributes, 'alt') ?? '';
        return src ? `![${alt}](${src})` : '';
      })
      .replace(/<Kbd>([\s\S]*?)<\/Kbd>/g, '`$1`')
      // El catálogo de alcances sale del contrato, igual que en la página.
      .replace(/^[ \t]*<ApiScopes\s*\/>[ \t]*$/gm, () =>
        ['| Alcance | Qué deja hacer |', '| --- | --- |', ...getApiIndex().scopes.map((scope) => `| \`${scope.name}\` | ${scope.description} |`)].join('\n'),
      )
      // La nota de lo que todavía no está abierto: solo mientras el sitio está en `preview`.
      .replace(/^[ \t]*<PreviewNote\s*\/>[ \t]*$/gm, () => (site.apiStatus === 'preview' ? quote(site.previewNote) : ''))
      .replace(/<PreviewNote>\s*\n([\s\S]*?)\n\s*<\/PreviewNote>/g, (_match, content: string) =>
        site.apiStatus === 'preview' ? quote(content) : '',
      )
      .replace(/<Note>\s*\n([\s\S]*?)\n\s*<\/Note>/g, (_match, content: string) => quote(content))
      .replace(/<Question\s+title="([^"]*)">/g, '### $1')
      .replace(/^[ \t]*<Card\b([^>]*?)(?:\/>|>([\s\S]*?)<\/Card>)/gm, (_match, attributes: string, content?: string) => {
        const title = attribute(attributes, 'title') ?? '';
        const href = attribute(attributes, 'href');
        const description = content?.trim().replace(/\s+/g, ' ');
        return `- ${href ? `[${title}](${href})` : title}${description ? `: ${description}` : ''}`;
      })
      // En la referencia, cada operación trae su título en el MDX y sus datos aparte.
      .replace(/^[ \t]*<\/?ApiOperation\b[^>]*>[ \t]*$/gm, '')
      .replace(/^\{\/\*[\s\S]*?\*\/\}$/gm, '')
      // Un título con ancla propia (`## Título [#ancla]`) queda sin la marca.
      .replace(/^(#{1,6} .*?)[ \t]*\[#[^\]]+\][ \t]*$/gm, '$1')
      .replace(/^[ \t]*<\/?(?:Steps|Faq|Cards|Question)\b[^>]*>[ \t]*$/gm, '')
  );
}

/** Una página entera como Markdown: título, resumen y contenido. */
export async function pageToMarkdown(page: DocsPage): Promise<string> {
  const raw = await page.data.getText('raw');
  const reference = page.data.reference ? getApiTag(page.data.reference) : undefined;
  const content = reference ? referenceToMarkdown(raw, reference) : mdxToMarkdown(raw);
  return `${[`# ${page.data.title}`, page.data.description, content].filter(Boolean).join('\n\n')}\n`;
}

/**
 * Una página de la referencia: lo que el MDX trae escrito (la introducción y
 * las tablas) y, en el lugar de las operaciones, su detalle completo.
 */
function referenceToMarkdown(raw: string, reference: NonNullable<ReturnType<typeof getApiTag>>): string {
  const marker = '\u0000operaciones\u0000';
  const withoutOperations = raw.replace(/<ApiOperation\b[^>]*>[\s\S]*?<\/ApiOperation>/g, marker);
  const [before = '', ...rest] = mdxToMarkdown(withoutOperations).split(marker);
  const after = rest.at(-1) ?? '';
  return [before.trim(), operationsToMarkdown(reference), after.trim()].filter(Boolean).join('\n\n');
}
