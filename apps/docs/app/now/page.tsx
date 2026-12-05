import type { Metadata } from 'next';
import { NowView } from '@/components/now/now-view';
import { getNowPosts } from '@/lib/now-source';
import { getSpace } from '@/lib/site';

const space = getSpace('now');

export const metadata: Metadata = { title: space.title, description: space.summary };

/** «Ahora»: el blog de Olibia, con lo último del changelog al final. */
export default function NowPage() {
  return <NowView posts={getNowPosts()} />;
}
