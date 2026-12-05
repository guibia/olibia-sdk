import { getCurrentUser } from 'olibia/server';

const SECRET_MARKER = 'only-on-the-server';

export default async function getBalance(taxId: string): Promise<{ taxId: string; balance: number; marker: string; user: string }> {
  if (taxId === 'boom') throw new Error('ERP unavailable');
  const user = await getCurrentUser();
  return { taxId, balance: 1250000, marker: SECRET_MARKER, user: user.id };
}
