import { Avatar, Stack } from 'olibia/client';

export const AvatarSample = () => (
  <Stack direction="row" gap="small" align="center">
    <Avatar name="Ana Ruiz" />
    <Avatar name="Comercial Andina" size="large" src="https://cdn.example.com/logos/comercial-andina.png" />
  </Stack>
);
