import { Progress, Stack } from 'olibia/client';

export const ProgressSample = () => (
  <Stack>
    <Progress label="Cuotas pagadas" value={4} max={12} />
    <Progress label="Meta del trimestre" value={72} shape="circle" />
  </Stack>
);
