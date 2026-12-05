import { Extensions, isOlibiaError } from 'olibia';
import {
  Forms,
  Stack,
  Typography,
  confirm,
  createRecord,
  fetch,
  runAction,
  showDialog,
  showToast,
  updateRecord,
  useForm,
  type DialogProps
} from 'olibia/client';

const schema = {
  reason: Forms.string().multiline(),
  amount: Forms.currency().min(1),
  due: Forms.plainDate().optional(),
  notify: Forms.boolean(),
  owner: Forms.user().optional(),
  invoice: Forms.record().object('invoice').optional(),
  stage: Forms.property('stage').optional()
};

const StartDialog = ({ hideDialog }: DialogProps) => {
  const { Form, SubmitButton, TextArea, CurrencyInput, PlainDateInput, Toggle, UserCombobox, RecordCombobox, PropertyInput, Combobox, change } =
    useForm(schema, { amount: 500 }, values => (values.amount > 10_000 ? { amount: 'Too much.' } : undefined));
  return (
    <Stack>
      <Typography.Body>The collection starts today.</Typography.Body>
      <Form
        onSubmit={async values => {
          const reason: string = values.reason;
          const due: string | undefined = values.due;
          await createRecord({ object: 'task', values: { title: reason, due: due ?? null, notify: values.notify } });
          change('reason', '');
          hideDialog();
        }}
      >
        <TextArea name="reason" label="Reason" />
        <CurrencyInput name="amount" label="Amount" />
        <PlainDateInput name="due" label="Due date" />
        <Toggle name="notify" label="Notify the owner" />
        <UserCombobox name="owner" label="Owner" />
        <RecordCombobox name="invoice" label="Invoice" />
        <PropertyInput name="stage" label="Stage" />
        <Combobox name="reason" label="Reason" options={['Late', { value: 'dispute', label: 'Dispute' }]} />
        {/* @ts-expect-error `amount` is not a text field */}
        <TextArea name="amount" label="Amount" />
        {/* @ts-expect-error the schema has no field with this name */}
        <CurrencyInput name="total" label="Total" />
        <SubmitButton label="Start collection" />
      </Form>
    </Stack>
  );
};

export default Extensions.defineExtension({
  type: 'record-action',
  id: 'start-collection',
  label: 'Start collection',
  objects: ['company'],
  onTrigger: async ({ recordId, object, context }) => {
    if (!(await confirm({ title: 'Start collection', confirmLabel: 'Start collection', confirmVariant: 'destructive' }))) return;
    await showDialog({ title: 'Start collection', Dialog: StartDialog, size: 'small' });
    await updateRecord({ object, id: recordId, values: { collection_status: 'started' } });
    await runAction('crm.note.create', { record_id: recordId, text: `Started by ${context.user.id}` }, { dryRun: true });
    try {
      const response = await fetch('https://api.example.com/collections', { method: 'POST', body: { recordId }, connection: 'billing' });
      if (!response.ok) await showToast({ title: 'The billing system answered an error', variant: 'error' });
    } catch (error) {
      if (isOlibiaError(error) && error.code === 'unavailable') await showToast({ title: 'Not available yet' });
    }
  }
});
