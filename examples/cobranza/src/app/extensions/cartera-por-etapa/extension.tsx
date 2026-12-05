import { Extensions } from 'olibia';
import { Button, Chart, Destinations, Stack, aggregateQuery, navigate, showDialog, type DialogProps } from 'olibia/client';

// Una acción sobre el objeto entero: aparece en el buscador cuando la persona
// está en los negocios. Muestra la cartera sin salir de donde está.

const PortfolioDialog = ({ hideDialog }: DialogProps) => (
  <Stack>
    <Chart
      kind="bar"
      title="Monto por etapa"
      query={aggregateQuery({
        object: 'deal',
        groupBy: { field: 'stage_id' },
        measure: { type: 'sum', field: 'amount' }
      })}
    />
    <Button
      emphasis="primary"
      onClick={async () => {
        hideDialog();
        await navigate(Destinations.appPage('resumen'));
      }}
    >
      Abrir el resumen de cobranza
    </Button>
  </Stack>
);

export default Extensions.defineExtension({
  type: 'object-action',
  id: 'cartera-por-etapa',
  label: 'Ver cartera por etapa',
  icon: 'bar',
  objects: ['deal'],
  onTrigger: async () => {
    await showDialog({ title: 'Cartera por etapa', size: 'medium', Dialog: PortfolioDialog });
  }
});
