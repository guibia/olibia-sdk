import { Badge, Stack, StatusBadge } from 'olibia/client';

export const BadgeSample = () => (
  <Stack direction="row" gap="small">
    <Badge>Borrador</Badge>
    <Badge tone="info">En revisión</Badge>
    <StatusBadge tone="success">Al día</StatusBadge>
    <StatusBadge tone="error" label="Vencida" />
  </Stack>
);
