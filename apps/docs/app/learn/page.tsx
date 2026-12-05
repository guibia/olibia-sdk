import type { Metadata } from 'next';
import { SpaceEmpty } from '@/components/space-empty';
import { getSpace } from '@/lib/site';

const space = getSpace('learn');

export const metadata: Metadata = { title: space.title, description: space.summary };

/** La portada de Aprende: todavía sin páginas. */
export default function LearnSpacePage() {
  return <SpaceEmpty spaceKey="learn" />;
}
