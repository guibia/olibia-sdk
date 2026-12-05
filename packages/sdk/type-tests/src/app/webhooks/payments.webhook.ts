import { Response, createWebhookHandler, timingSafeEqual, type WebhookHandler } from 'olibia/server';

const handler: WebhookHandler = async request => {
  const signature = request.headers.get('x-signature') ?? '';
  if (!timingSafeEqual(signature, 'expected')) return new Response('Invalid signature', { status: 401 });
  const payment = await request.json<{ invoice: string; amount: number }>();
  return Response.json({ received: payment.invoice, amount: payment.amount });
};

export default handler;

export const register = () => createWebhookHandler({ fileName: 'src/app/webhooks/payments.webhook.ts', externalId: 'billing' });
