import { Chart, Column, Columns, Stats, aggregateQuery } from 'olibia/client';

export const ColumnsSample = () => (
  <Columns>
    <Column>
      <Stats items={[{ label: 'Negocios en cartera', value: 42, format: 'number' }]} />
    </Column>
    <Column>
      <Chart
        kind="pie"
        title="Negocios por etapa"
        query={aggregateQuery({ object: 'deal', groupBy: { field: 'stage_id' }, measure: { type: 'count' } })}
      />
    </Column>
  </Columns>
);
