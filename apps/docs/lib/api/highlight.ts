import { createHighlighter, type Highlighter } from 'shiki';

// El mismo resaltado de los bloques de código del contenido, para los ejemplos
// de la referencia, que no pasan por MDX. Corre al compilar las páginas.
const THEMES = { light: 'github-light-default', dark: 'github-dark-default' } as const;

let highlighter: Promise<Highlighter> | undefined;

function getHighlighter(): Promise<Highlighter> {
  highlighter ??= createHighlighter({ themes: Object.values(THEMES), langs: ['bash', 'json', 'http'] });
  return highlighter;
}

/** El HTML de un bloque de código resaltado, con los colores de los dos temas como variables. */
export async function highlightCode(code: string, lang: 'bash' | 'json' | 'http'): Promise<string> {
  const instance = await getHighlighter();
  return instance.codeToHtml(code, { lang, themes: THEMES, defaultColor: false });
}
