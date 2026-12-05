import { Stats } from 'olibia/client';

export const StatsSample = () => (
  <Stats
    items={[
      { label: 'Cartera total', value: 184500000, format: 'currency' },
      { label: 'Negocios en cartera', value: 42, format: 'number' },
      { label: 'Cobrado este mes', value: 0.37, format: 'percent', hint: 'Sobre la cartera del mes' }
    ]}
  />
);
