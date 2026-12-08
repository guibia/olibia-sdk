import { fetch, getWorkspaceConnection } from 'olibia/server';

/** El saldo de una empresa en el ERP. Corre en el servidor: la credencial nunca llega al navegador. */
export default async function getErpBalance(companyId: string): Promise<number> {
  // La conexión se declara en `olibia.config.ts` y su valor se carga en Olibia.
  const erp = await getWorkspaceConnection('erp');
  if (erp.kind !== 'secret') throw new Error('La conexión del ERP tiene que ser una credencial.');

  const response = await fetch(`https://erp.example.com/api/saldos/${encodeURIComponent(companyId)}`, {
    headers: { Authorization: `Bearer ${erp.value}` }
  });
  if (!response.ok) throw new Error(`El ERP respondió ${response.status}.`);
  const { balance } = await response.json<{ balance: number }>();
  return balance;
}
