import { Avatar, Badge, Stack, Typography } from 'olibia/client';

export const StackSample = () => (
  <Stack direction="row" gap="small" align="center">
    <Avatar name="Ana Ruiz" size="small" />
    <Typography.Body>Ana Ruiz</Typography.Body>
    <Badge tone="success">Al día</Badge>
  </Stack>
);
