import { isOlibiaError } from 'olibia';
import { fetch } from 'olibia/client';

// ── La llamada firmada al ERP ───────────────────────────────────────────────
//
// El código de la app no tiene red. Sale por Olibia con `fetch` de
// `olibia/client`: Olibia revisa que el destino esté en
// `permittedHosts.fetch`, firma el pedido y le agrega la credencial de la
// conexión `erp`. Con `olibia dev`, la llamada sale desde tu máquina.

export const ERP_API = 'https://erp.example.com/api';
export const ERP_SITE = 'https://erp.example.com';

export interface ErpBalance {
  balance: number;
  overdueInvoices: number;
}

export type ErpBalanceResult =
  | { status: 'ready'; balance: ErpBalance }
  /** Las llamadas firmadas todavía no corren en una app subida. */
  | { status: 'unavailable' }
  | { status: 'failed' };

const parseBalance = (body: unknown): ErpBalance | null => {
  if (typeof body !== 'object' || body === null) return null;
  const { balance, overdue_invoices: overdueInvoices } = body as { balance?: unknown; overdue_invoices?: unknown };
  if (typeof balance !== 'number') return null;
  return { balance, overdueInvoices: typeof overdueInvoices === 'number' ? overdueInvoices : 0 };
};

/** El saldo de una empresa en el ERP. Nunca lanza: dice cómo le fue. */
export const getErpBalance = async (companyId: string): Promise<ErpBalanceResult> => {
  try {
    const response = await fetch(`${ERP_API}/saldos/${encodeURIComponent(companyId)}`, { connection: 'erp' });
    if (!response.ok) return { status: 'failed' };
    const balance = parseBalance(response.body);
    return balance ? { status: 'ready', balance } : { status: 'failed' };
  } catch (error) {
    if (isOlibiaError(error) && error.code === 'unavailable') return { status: 'unavailable' };
    return { status: 'failed' };
  }
};
