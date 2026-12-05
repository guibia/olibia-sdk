import { buildLlmsIndex } from '@/lib/llms';

// Para agentes: el índice del sitio. Se genera al compilar.
export const revalidate = false;

export function GET() {
  return new Response(buildLlmsIndex(), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
