import { Extensions } from 'olibia';
import {
  Button,
  Chart,
  Destinations,
  Section,
  Stats,
  Table,
  aggregateQuery,
  aggregateRecords,
  navigate,
  recordsQuery,
  useAsyncCache
} from 'olibia/client';

// La página de la app: aparece en la pantalla Apps. Se lee de arriba hacia abajo:
// las cifras, la gráfica que las explica y la tabla con el detalle.
const Page = () => {
  // Tres cifras que pide la app. Con `useAsyncCache` cargan a la vez.
  const { values } = useAsyncCache({
    portfolio: () => aggregateRecords({ object: 'deal', measure: { type: 'sum', field: 'amount' } }),
    deals: () => aggregateRecords({ object: 'deal', measure: { type: 'count' } }),
    average: () => aggregateRecords({ object: 'deal', measure: { type: 'average', field: 'amount' } })
  });

  return (
    <>
      <Section
        title="Cartera"
        actions={
          <Button icon="settings" onClick={() => navigate(Destinations.appSettings())}>
            Abrir ajustes
          </Button>
        }
      >
        <Stats
          items={[
            { label: 'Cartera total', value: values.portfolio.total, format: 'currency' },
            { label: 'Negocios en cartera', value: values.deals.total, format: 'number' },
            { label: 'Monto promedio por negocio', value: values.average.total, format: 'currency' }
          ]}
        />
        {/* El agregado lo corre Olibia, con los permisos de quien mira. */}
        <Chart
          kind="bar"
          title="Cartera por etapa"
          query={aggregateQuery({
            object: 'deal',
            groupBy: { field: 'stage_id' },
            measure: { type: 'sum', field: 'amount' }
          })}
        />
      </Section>

      <Section title="Negocios con más saldo">
        {/* Las filas no pasan por el código de la app: Olibia las trae, las pagina y las pinta. */}
        <Table
          query={recordsQuery({ object: 'deal', sort: [{ field: 'amount', dir: 'desc' }], limit: 15 })}
          columns={[{ field: 'name' }, { field: 'amount', format: 'currency' }, { field: 'stage_id' }]}
          emptyTitle="Todavía no hay negocios"
          onRowClick={row => navigate(Destinations.record({ object: 'deal', recordId: row.id }))}
        />
      </Section>
    </>
  );
};

export default Extensions.definePage({
  name: 'Cobranza',
  icon: 'wallet',
  variant: 'full',
  Page
});
