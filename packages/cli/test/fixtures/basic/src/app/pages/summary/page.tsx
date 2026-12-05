import { Extensions } from 'olibia';
import { Section, Typography } from 'olibia/client';

const Page = () => (
  <Section title="Resumen">
    <Typography.Body>Cartera del mes</Typography.Body>
  </Section>
);

export default Extensions.definePage({
  name: 'Resumen de cobros',
  icon: 'chart',
  variant: 'full',
  Page
});
