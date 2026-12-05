import { isOlibiaError } from 'olibia';
import { createRecord, runAction, showToast, updateRecord } from 'olibia/client';

/** Baja el saldo de un negocio y emite el recibo con una acción personalizada del espacio. */
export const registerPayment = async (dealId: string, balance: number): Promise<void> => {
  try {
    // Escribe como quien mira. Lo que los hooks leyeron de ese objeto se vuelve a leer solo.
    await updateRecord({ object: 'deal', id: dealId, values: { amount: balance } });
    // Una acción del catálogo de Olibia, por su clave.
    await runAction('custom.emitir-recibo', { deal_id: dealId });
    await showToast({ title: 'Pago registrado', variant: 'success' });
  } catch (error) {
    // El código dice qué pasó: la persona no tiene permiso, o a la app le falta un alcance.
    if (isOlibiaError(error) && (error.code === 'forbidden' || error.code === 'scope_missing')) {
      await showToast({ title: 'No tienes permiso para cambiar este negocio', variant: 'error' });
      return;
    }
    throw error;
  }
};

/** Crea un negocio y devuelve su id. */
export const createFollowUpDeal = async (companyName: string): Promise<string> => {
  const deal = await createRecord({ object: 'deal', values: { name: `Seguimiento de ${companyName}` } });
  return deal.id;
};
