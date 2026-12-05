import { useState } from 'react';
import { Extensions } from 'olibia';
import { Typography } from 'olibia/client';
import getBalance from '../../../../lib/balance.server';

const Widget = () => {
  const [taxId] = useState('900123456');
  void getBalance(taxId);
  return <Typography.Body>Saldo al día</Typography.Body>;
};

const extension = Extensions.defineExtension({
  type: 'record-widget',
  id: 'balance',
  label: 'Saldo',
  objects: 'company',
  Widget
});

export default extension;
