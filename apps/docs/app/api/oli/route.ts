import Anthropic from '@anthropic-ai/sdk';
import { OLI_LIMITS, type OliErrorCode, type OliStreamEvent } from '@/lib/oli';
import {
  OLI_EFFORT,
  OLI_MODEL,
  OLI_RULES,
  OLI_USES_FALLBACK,
  clientKey,
  getOliDocumentation,
  parseOliRequest,
  takeOliSlot,
} from '@/lib/oli-server';

/**
 * Oli responde preguntas sobre la documentación.
 *
 * Recibe la conversación (`OliRequest`) y devuelve un flujo de líneas JSON
 * (`OliStreamEvent`): el texto a medida que llega y, al final, `done` o
 * `error`. Las credenciales salen del entorno (`ANTHROPIC_API_KEY`); sin
 * ellas, responde `unavailable` y el panel lo dice.
 */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

let client: Anthropic | undefined;

function getClient(): Anthropic {
  client ??= new Anthropic();
  return client;
}

function jsonError(code: OliErrorCode, status: number): Response {
  return Response.json({ error: code }, { status, headers: { 'Cache-Control': 'no-store' } });
}

/** Traduce un error del SDK al código que entiende el panel. */
function toErrorCode(error: unknown): OliErrorCode {
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return 'unavailable';
  }
  if (error instanceof Anthropic.RateLimitError) return 'busy';
  if (error instanceof Anthropic.InternalServerError || error instanceof Anthropic.APIConnectionError) return 'busy';
  if (error instanceof Anthropic.BadRequestError) return 'invalid';
  // Un error del SDK que no vino de la API es de configuración: sin credenciales.
  if (error instanceof Anthropic.AnthropicError && !(error instanceof Anthropic.APIError)) return 'unavailable';
  return 'failed';
}

export async function POST(request: Request): Promise<Response> {
  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > OLI_LIMITS.bodyBytes) return jsonError('invalid', 413);

  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > OLI_LIMITS.bodyBytes) return jsonError('invalid', 413);
    body = JSON.parse(text);
  } catch {
    return jsonError('invalid', 400);
  }

  const parsed = parseOliRequest(body);
  if (!parsed) return jsonError('invalid', 400);
  if (!takeOliSlot(clientKey(request.headers))) return jsonError('rate_limited', 429);

  const documentation = await getOliDocumentation();
  const history = parsed.messages.slice(0, -1);
  const question = parsed.messages[parsed.messages.length - 1]!.content;

  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...history.map((turn) => ({ role: turn.role, content: turn.content })),
    {
      role: 'user',
      content: [
        ...(parsed.page ? [{ type: 'text' as const, text: `<pagina_abierta>${parsed.page}</pagina_abierta>` }] : []),
        { type: 'text' as const, text: question },
      ],
    },
  ];

  let anthropic: Anthropic;
  try {
    anthropic = getClient();
  } catch (error) {
    return jsonError(toErrorCode(error), 503);
  }

  const encoder = new TextEncoder();
  const stream = anthropic.beta.messages.stream(
    {
      model: OLI_MODEL,
      max_tokens: 16000,
      output_config: { effort: OLI_EFFORT },
      // Las reglas y la documentación no cambian entre pedidos: van primero y
      // quedan en caché una hora. Lo que varía (la conversación) va después.
      system: [
        { type: 'text', text: OLI_RULES },
        { type: 'text', text: documentation, cache_control: { type: 'ephemeral', ttl: '1h' } },
      ],
      messages,
      ...(OLI_USES_FALLBACK
        ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
        : {}),
    },
    { signal: request.signal },
  );

  const output = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: OliStreamEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      try {
        for await (const event of stream) {
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
            send({ type: 'text', text: event.delta.text });
          }
        }
        const message = await stream.finalMessage();
        if (message.stop_reason === 'refusal') {
          send({ type: 'error', code: 'refusal' });
        } else {
          send({ type: 'done', truncated: message.stop_reason === 'max_tokens' });
        }
      } catch (error) {
        // La persona cerró el panel o detuvo la respuesta: no hay a quién avisar.
        if (error instanceof Anthropic.APIUserAbortError || request.signal.aborted) return;
        send({ type: 'error', code: toErrorCode(error) });
      } finally {
        try {
          controller.close();
        } catch {
          // Ya estaba cerrado porque la conexión se cortó.
        }
      }
    },
    cancel() {
      stream.abort();
    },
  });

  return new Response(output, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
    },
  });
}
