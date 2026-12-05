import { getCurrentUser, kv } from 'olibia/server';

// ── Una función de servidor ─────────────────────────────────────────────────
//
// Todo archivo `*.server.ts` exporta por defecto una función asíncrona. El
// código del cliente la importa y la llama como a cualquier otra: el comando
// reemplaza esa importación por una llamada a Olibia. Solo cruza JSON.
//
// En una app subida todavía no corre (responde
// `server_functions_unavailable`). Con `olibia dev` corre en tu máquina.

export type PaymentPlanInput = {
  recordId: string;
  amount: number;
  installments: number;
  /** El día de la primera cuota, como AAAA-MM-DD. */
  firstDueDate: string;
};

export type Installment = {
  number: number;
  dueDate: string;
  amount: number;
};

export type PaymentPlan = {
  installments: Installment[];
  total: number;
  /** El nombre de quien lo calculó. */
  preparedBy: string;
};

const MAX_INSTALLMENTS = 24;
const CENTS = 100;

const addMonths = (day: string, months: number): string => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + months);
  return date.toISOString().slice(0, 10);
};

/** Reparte un saldo en cuotas mensuales. La última absorbe los centavos que sobran. */
export default async function buildPaymentPlan(input: PaymentPlanInput): Promise<PaymentPlan> {
  if (!(input.amount > 0)) throw new Error('El saldo a repartir tiene que ser mayor que cero.');
  const count = Math.min(Math.max(Math.trunc(input.installments), 1), MAX_INSTALLMENTS);
  const base = Math.floor((input.amount / count) * CENTS) / CENTS;
  const installments: Installment[] = Array.from({ length: count }, (_item, index) => ({
    number: index + 1,
    dueDate: addMonths(input.firstDueDate, index),
    amount: index === count - 1 ? Math.round((input.amount - base * (count - 1)) * CENTS) / CENTS : base
  }));

  const user = await getCurrentUser();
  const plan: PaymentPlan = { installments, total: input.amount, preparedBy: user.name ?? 'Alguien del equipo' };
  // Queda guardado por empresa, para la app y para este espacio.
  await kv.set(`plan:${input.recordId}`, plan);
  return plan;
}
