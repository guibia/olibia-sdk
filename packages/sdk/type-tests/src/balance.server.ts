import { Headers, Request, Response, fetch, getUserToken, kv, process, timingSafeEqual } from 'olibia/server';

// A server file imports the network and the environment from `olibia/server`:
// there is no global `fetch` or `process` in the code of an app.

interface Invoice {
  amount: number;
}

export default async function balance(recordId: string): Promise<{ balance: number; cached: boolean }> {
  const cached = await kv.get<number>(`balance:${recordId}`);
  if (cached !== null) return { balance: cached, cached: true };

  const host: string | undefined = process.env.BILLING_HOST;
  const headers = new Headers({ accept: 'application/json' });
  headers.set('authorization', `Bearer ${await getUserToken()}`);
  const request = new Request(`https://${host ?? 'api.example.com'}/companies/${recordId}/invoices`, { method: 'GET', headers });
  const response: Response = await fetch(request);
  if (!response.ok) throw new Error(`The billing system answered ${response.status}.`);

  const invoices = await response.json<Invoice[]>();
  const total = invoices.reduce((sum, invoice) => sum + invoice.amount, 0);
  const signature = response.headers.get('x-signature') ?? '';
  if (!timingSafeEqual(signature, process.env.BILLING_SIGNATURE ?? '')) await kv.delete(`balance:${recordId}`);
  await kv.set(`balance:${recordId}`, total, { ttlSeconds: 60 });
  return { balance: total, cached: false };
}

// @ts-expect-error the environment is read only
process.env.BILLING_HOST = 'other';

// @ts-expect-error a status is a number
export const broken = new Response(null, { status: 'ok' });
