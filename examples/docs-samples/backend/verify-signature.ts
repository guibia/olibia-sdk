import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const FIVE_MINUTES_MS = 5 * 60 * 1000;

interface IncomingRequest {
  method: string;
  /** La URL completa que recibió el pedido, con su query. */
  url: string;
  headers: Record<string, string | undefined>;
  /** El cuerpo tal como llegó, sin convertir. */
  rawBody: Buffer;
}

export const isFromOlibia = (request: IncomingRequest, signingSecret: string): boolean => {
  const timestamp = request.headers['x-olibia-timestamp'];
  const signature = request.headers['x-olibia-signature'];
  if (!timestamp || !signature) return false;

  // Un pedido viejo se rechaza: así una firma copiada no se puede repetir.
  const age = Math.abs(Date.now() - Number(timestamp) * 1000);
  if (!Number.isFinite(age) || age > FIVE_MINUTES_MS) return false;

  const bodyHash = createHash('sha256').update(request.rawBody).digest('hex');
  const base = `v1:${timestamp}:${request.method.toUpperCase()}:${request.url}:${bodyHash}`;
  const expected = `v1=${createHmac('sha256', signingSecret).update(base).digest('hex')}`;

  const received = Buffer.from(signature);
  const computed = Buffer.from(expected);
  return received.length === computed.length && timingSafeEqual(received, computed);
};
