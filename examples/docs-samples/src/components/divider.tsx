import { Divider, Stack, Typography } from 'olibia/client';

export const DividerSample = () => (
  <Stack>
    <Typography.Body>Saldo al cierre del mes anterior.</Typography.Body>
    <Divider />
    <Typography.Body>Movimientos del mes en curso.</Typography.Body>
  </Stack>
);
