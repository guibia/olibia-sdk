import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SpaceEmpty } from '@/components/space-empty';
import { getSpace } from '@/lib/site';

const space = getSpace('docs');
const areas = space.areas ?? [];

interface PageProps {
  params: Promise<{ area: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  return areas.map((area) => ({ area: area.key }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { area: key } = await params;
  const area = areas.find((item) => item.key === key);
  if (!area) return {};
  return { title: area.title, description: area.summary };
}

/** La portada de un área de Documentación (General, CRM…): todavía sin páginas. */
export default async function DocsAreaPage({ params }: PageProps) {
  const { area: key } = await params;
  const area = areas.find((item) => item.key === key);
  if (!area) notFound();
  return <SpaceEmpty spaceKey="docs" area={area} />;
}
