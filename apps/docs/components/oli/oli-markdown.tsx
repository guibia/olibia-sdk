'use client';

import Link from 'next/link';
import { useRef, useState, type ComponentPropsWithoutRef } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { RiCheckLine, RiFileCopyLine } from '@remixicon/react';

/** Un bloque de código de la respuesta, con su botón para copiarlo. */
function CodeBlock(props: ComponentPropsWithoutRef<'pre'>) {
  const ref = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(ref.current?.textContent ?? '');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Sin permiso para el portapapeles: el texto se puede seleccionar a mano.
    }
  };

  return (
    <div className="oli-code">
      <pre ref={ref} {...props} />
      <button type="button" className="oli-code-copy" onClick={copy} aria-label={copied ? 'Copiado' : 'Copiar el código'}>
        {copied ? <RiCheckLine size={14} aria-hidden /> : <RiFileCopyLine size={14} aria-hidden />}
      </button>
    </div>
  );
}

/**
 * La respuesta de Oli en Markdown. Sin HTML crudo ni imágenes; los enlaces a
 * páginas del sitio navegan sin recargar y los de afuera abren otra pestaña.
 */
export function OliMarkdown({ text, onNavigate }: { text: string; onNavigate?: () => void }) {
  const components: Components = {
    a: ({ href = '', children }) =>
      href.startsWith('/') ? (
        <Link href={href} onClick={onNavigate}>
          {children}
        </Link>
      ) : (
        <a href={href} target="_blank" rel="noreferrer">
          {children}
        </a>
      ),
    pre: ({ node: _node, ...rest }) => <CodeBlock {...rest} />,
    table: ({ node: _node, ...rest }) => (
      <div className="oli-table">
        <table {...rest} />
      </div>
    ),
  };

  return (
    <div className="oli-md">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components} disallowedElements={['img']} unwrapDisallowed>
        {text}
      </ReactMarkdown>
    </div>
  );
}
