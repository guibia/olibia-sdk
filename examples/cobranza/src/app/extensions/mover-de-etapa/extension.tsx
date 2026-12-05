import { Extensions } from 'olibia';
import { Forms, confirm, runRecordBatches, showDialog, showToast, updateRecord, useForm, type DialogProps } from 'olibia/client';

// Una acción sobre los negocios seleccionados en un listado.

const schema = {
  stage: Forms.property('stage_id')
};

const dealsOf = (count: number): string => (count === 1 ? '1 negocio' : `${count} negocios`);

const MoveDialog = ({ recordIds, hideDialog }: DialogProps & { recordIds: string[] }) => {
  const { Form, PropertyInput, SubmitButton } = useForm(schema);
  return (
    <Form
      onSubmit={async ({ stage }) => {
        const accepted = await confirm({
          title: `Mover ${dealsOf(recordIds.length)}`,
          text: 'Todos quedan en la etapa elegida.',
          confirmLabel: 'Mover negocios'
        });
        if (!accepted) return;
        // Las selecciones grandes se procesan de a tandas. Una tanda que falla no corta las demás.
        const summary = await runRecordBatches(recordIds, async batch => {
          for (const id of batch) await updateRecord({ object: 'deal', id, values: { stage_id: stage } });
        });
        await showToast({
          title: summary.failed === 0 ? 'Negocios movidos' : 'Algunos negocios no se movieron',
          text: `${summary.succeeded} de ${dealsOf(summary.total)}.`,
          variant: summary.failed === 0 ? 'success' : 'warning'
        });
        hideDialog();
      }}
    >
      <PropertyInput name="stage" label="Etapa de destino" />
      <SubmitButton label="Mover negocios" />
    </Form>
  );
};

export default Extensions.defineExtension({
  type: 'bulk-record-action',
  id: 'mover-de-etapa',
  label: 'Mover de etapa',
  icon: 'swap',
  objects: ['deal'],
  onTrigger: async ({ recordIds }) => {
    await showDialog({
      title: 'Mover de etapa',
      size: 'small',
      Dialog: ({ hideDialog }) => <MoveDialog recordIds={recordIds} hideDialog={hideDialog} />
    });
  }
});
