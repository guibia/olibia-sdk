import type { Metadata } from 'next';
import { ChangelogView } from '@/components/changelog/changelog-view';
import { getSpace } from '@/lib/site';

const space = getSpace('changelog');

export const metadata: Metadata = { title: space.title, description: space.summary };

/** El changelog: lo nuevo en Olibia, con su línea de tiempo y sus filtros por producto. */
export default function ChangelogPage() {
  return <ChangelogView />;
}
