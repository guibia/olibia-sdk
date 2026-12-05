import { Stack, Typography } from 'olibia/client';

export const TypographySample = () => (
  <Stack gap="small">
    <Typography.Title>Cartera del mes</Typography.Title>
    <Typography.Subtitle>Negocios con saldo pendiente</Typography.Subtitle>
    <Typography.Body>Cada negocio muestra su saldo y su etapa.</Typography.Body>
    <Typography.Caption>Los montos están en pesos colombianos.</Typography.Caption>
  </Stack>
);
