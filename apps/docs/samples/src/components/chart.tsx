import { Chart, aggregateQuery } from 'olibia/client';

// Con un agregado: Olibia lo calcula con los permisos de quien mira.
export const PortfolioChart = () => (
  <Chart
    kind="bar"
    title="Cartera por etapa"
    query={aggregateQuery({ object: 'deal', groupBy: { field: 'stage_id' }, measure: { type: 'sum', field: 'amount' } })}
  />
);

// Con puntos propios.
export const PaymentsChart = () => (
  <Chart
    kind="line"
    title="Pagos recibidos por mes"
    height="small"
    points={[
      { label: 'Enero', value: 12400000 },
      { label: 'Febrero', value: 9800000 },
      { label: 'Marzo', value: 15100000 }
    ]}
  />
);
