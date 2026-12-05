import { buildLlmsFull } from '@/lib/llms';

// Para agentes: todo el contenido escrito en un solo archivo. Se genera al compilar.
export const revalidate = false;

export async function GET() {
  return new Response(await buildLlmsFull(), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
