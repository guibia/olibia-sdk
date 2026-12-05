import { Button, Section, Typography, showToast } from 'olibia/client';

export const SectionSample = () => (
  <>
    <Section
      title="Facturas vencidas"
      description="Las que pasaron su fecha de pago."
      count={3}
      actions={<Button onClick={() => showToast({ title: 'Recordatorios enviados' })}>Enviar recordatorios</Button>}
    >
      <Typography.Body>El contenido de la sección va como hijo.</Typography.Body>
    </Section>
    <Section title="Historial de pagos" collapsible defaultCollapsed>
      <Typography.Body>Lo secundario va en una sección que se pliega.</Typography.Body>
    </Section>
  </>
);
