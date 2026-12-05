import { Extensions } from 'olibia';
import { runAction, runRecordBatches, showToast } from 'olibia/client';

export default Extensions.defineExtension({
  type: 'bulk-record-action',
  id: 'send-batch',
  label: 'Send reminders',
  objects: ['invoice'],
  onTrigger: async ({ recordIds }) => {
    const summary = await runRecordBatches(recordIds, async batch => {
      await runAction('custom.send_reminders', { record_ids: batch });
    });
    await showToast({ title: `Sent ${summary.succeeded} of ${summary.total}`, variant: summary.failed > 0 ? 'warning' : 'success' });
  }
});
