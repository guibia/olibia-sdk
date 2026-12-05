import type { ReactNode } from 'react';

const TOKEN = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/gu;

/**
 * Pinta el formato en línea de los textos del contrato: código, negrita y
 * enlaces. Los textos del contrato no pasan por MDX, así que no admiten más.
 */
export function Inline({ text }: { text: string }): ReactNode {
  return text.split(TOKEN).map((part, index) => {
    if (index % 2 === 0) return part;
    if (part.startsWith('`')) return <code key={index}>{part.slice(1, -1)}</code>;
    if (part.startsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>;
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/u.exec(part);
    return link ? (
      <a key={index} href={link[2]}>
        {link[1]}
      </a>
    ) : (
      part
    );
  });
}
