import { Extensions } from 'olibia';
import { Section } from 'olibia/client';

const Tab = () => <Section title="Historial de cobro" />;

export default Extensions.defineExtension({
  type: 'record-tab',
  id: 'collection-history',
  label: 'Cobranza',
  objects: ['company', 'deal'],
  Tab
});
