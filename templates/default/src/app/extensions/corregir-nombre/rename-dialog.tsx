import { Forms, confirm, showToast, updateRecord, useForm, useRecord } from 'olibia/client';

interface RenameDialogProps {
  object: string;
  recordId: string;
  hideDialog: () => void;
}

// El esquema del formulario. Los valores llegan a `onSubmit` ya validados.
const schema = {
  name: Forms.string()
};

export const RenameDialog = ({ object, recordId, hideDialog }: RenameDialogProps) => {
  // Lee solo la propiedad que necesita, con los permisos de quien mira.
  const { record } = useRecord({ object, id: recordId, fields: ['name'] });
  const currentName = String(record?.values.name ?? '');
  const { Form, TextInput, SubmitButton } = useForm(schema, { name: currentName });

  return (
    <Form
      onSubmit={async ({ name }) => {
        const accepted = await confirm({
          title: 'Cambiar el nombre de la empresa',
          text: `Va a quedar como «${name}».`,
          confirmLabel: 'Cambiar nombre'
        });
        if (!accepted) return;
        // Escribe como quien mira: si esa persona no puede editar la empresa, falla.
        await updateRecord({ object, id: recordId, values: { name } });
        await showToast({ title: 'Nombre actualizado', variant: 'success' });
        hideDialog();
      }}
    >
      <TextInput name="name" label="Nombre" />
      <SubmitButton label="Guardar nombre" />
    </Form>
  );
};
