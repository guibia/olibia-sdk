'use client';

import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { RiCheckLine, RiFileCopyLine } from '@remixicon/react';

/** El rótulo de la pestaña cuando el bloque no trae nombre de archivo. */
const LANGUAGE_LABELS: Record<string, string> = {
  bash: 'Terminal',
  sh: 'Terminal',
  shell: 'Terminal',
  zsh: 'Terminal',
  console: 'Terminal',
  ts: 'TypeScript',
  typescript: 'TypeScript',
  tsx: 'TSX',
  js: 'JavaScript',
  javascript: 'JavaScript',
  jsx: 'JSX',
  json: 'JSON',
  jsonc: 'JSON',
  html: 'HTML',
  css: 'CSS',
  http: 'HTTP',
  yaml: 'YAML',
  yml: 'YAML',
  md: 'Markdown',
  mdx: 'MDX',
  sql: 'SQL',
  graphql: 'GraphQL',
  diff: 'Diff',
  text: 'Texto',
  plaintext: 'Texto',
  txt: 'Texto',
};

type CodeBlockProps = ComponentProps<'pre'> & {
  /** Nombre del archivo: se escribe en el bloque como ```ts title="extension.tsx". */
  title?: string;
  'data-language'?: string;
  /** Atributo que deja el resaltador; acá no se usa. */
  icon?: unknown;
};

/**
 * Bloque de código: una pestaña con el nombre del archivo o el lenguaje, el
 * botón de copiar y el código ya resaltado al compilar.
 */
export function CodeBlock({ title, icon: _icon, children, ...props }: CodeBlockProps) {
  const preRef = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);
  const language = props['data-language'] ?? '';
  const label = title ?? LANGUAGE_LABELS[language] ?? (language || 'Código');

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = () => {
    const text = preRef.current?.textContent ?? '';
    navigator.clipboard.writeText(text).then(
      () => setCopied(true),
      (error: unknown) => console.error(error),
    );
  };

  return (
    <figure className="code-block">
      <figcaption className="code-block-head">
        <span className="code-block-tab">{label}</span>
        <button
          type="button"
          className="code-block-copy"
          onClick={copy}
          aria-label={copied ? 'Código copiado' : 'Copiar el código'}
          title={copied ? 'Copiado' : 'Copiar'}
        >
          {copied ? <RiCheckLine size={16} aria-hidden /> : <RiFileCopyLine size={16} aria-hidden />}
        </button>
      </figcaption>
      <pre ref={preRef} {...props}>
        {children}
      </pre>
    </figure>
  );
}
