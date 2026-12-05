import { Extensions } from 'olibia';
import { showToast } from 'olibia/client';

export default Extensions.defineExtension({
  type: 'record-action',
  id: 'start-collection',
  label: 'Iniciar cobranza',
  icon: 'play',
  objects: ['company'],
  onTrigger: async ({ recordId }) => {
    await showToast({ title: `Cobranza iniciada en ${recordId}` });
  }
});
