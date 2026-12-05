import { Extensions } from 'olibia';
import { alert } from 'olibia/client';

export default Extensions.defineExtension({
  type: 'object-action',
  id: 'import-invoices',
  label: 'Import invoices',
  objects: ['invoice'],
  onTrigger: ({ object }) => alert({ title: `Importing ${object}` })
});
