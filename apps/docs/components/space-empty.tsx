import { RiArrowRightLine } from '@remixicon/react';
import Link from 'next/link';
import { Icon } from '@/components/icons';
import { getSpace, type SpaceArea, type SpaceKey } from '@/lib/site';

interface SpaceEmptyProps {
  spaceKey: SpaceKey;
  /** El área abierta, en una sección que se divide en áreas (Documentación). */
  area?: SpaceArea;
}

/**
 * La portada de una sección o de un área que todavía no tiene páginas: su
 * ícono, qué va a haber y una sola salida, a Developers, que ya tiene
 * contenido.
 */
export function SpaceEmpty({ spaceKey, area }: SpaceEmptyProps) {
  const space = getSpace(spaceKey);
  const developers = getSpace('developers');

  return (
    <div className="space-empty">
      <span className="space-empty-icon">
        <Icon name={area?.icon ?? space.icon} size={20} filled />
      </span>
      <h1 className="space-empty-title">{area?.title ?? space.title}</h1>
      <p className="space-empty-text">{area?.summary ?? space.summary}</p>
      <Link href={developers.href} className="button button-secondary space-empty-link">
        Ir a {developers.title}
        <RiArrowRightLine size={16} aria-hidden />
      </Link>
    </div>
  );
}
