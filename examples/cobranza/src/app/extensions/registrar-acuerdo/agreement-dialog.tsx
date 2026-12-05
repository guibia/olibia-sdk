import { Forms, Stack, Typography, confirm, showToast, updateRecord, useForm, useRecord } from 'olibia/client';

interface AgreementDialogProps {
  recordId: string;
  hideDialog: () => void;
}

const schema = {
  amount: Forms.currency().min(1),
  // Un campo atado a una propiedad del negocio: Olibia pinta su control, con sus opciones.
  stage: Forms.property('stage_id')
};

export const AgreementDialog = ({ recordId, hideDialog }: AgreementDialogProps) => {
  // Lee solo lo que necesita, con los permisos de quien mira.
  const { record } = useRecord({ object: 'deal', id: recordId, fields: ['name', 'amount', 'stage_id'] });
  const currentAmount = typeof record?.values.amount === 'number' ? record.values.amount : undefined;
  const dealName = typeof record?.values.name === 'string' ? record.values.name : 'este negocio';

  const { Form, CurrencyInput, PropertyInput, SubmitButton } = useForm(
    schema,
    {
      ...(currentAmount === undefined ? {} : { amount: currentAmount }),
      ...(record?.values.stage_id === undefined ? {} : { stage: record.values.stage_id })
    },
    // Una validación propia, después de la del esquema.
    values =>
      currentAmount !== undefined && values.amount > currentAmount
        ? { amount: 'El acuerdo no puede superar el monto actual del negocio.' }
        : undefined
  );

  return (
    <Stack>
      <Typography.Body>{`El monto y la etapa de ${dealName} cambian al guardar.`}</Typography.Body>
      <Form
        onSubmit={async values => {
          const accepted = await confirm({
            title: 'Registrar el acuerdo',
            text: 'El negocio queda con el monto y la etapa del acuerdo.',
            confirmLabel: 'Registrar acuerdo'
          });
          if (!accepted) return;
          // Escribe como quien mira: si esa persona no puede editar el negocio, falla.
          await updateRecord({ object: 'deal', id: recordId, values: { amount: values.amount, stage_id: values.stage } });
          await showToast({ title: 'Acuerdo registrado', variant: 'success' });
          hideDialog();
        }}
      >
        <CurrencyInput name="amount" label="Monto acordado" />
        <PropertyInput name="stage" label="Etapa" />
        <SubmitButton label="Registrar acuerdo" />
      </Form>
    </Stack>
  );
};
