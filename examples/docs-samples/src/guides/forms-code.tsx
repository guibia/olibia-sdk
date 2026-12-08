import { Button, Forms, Stack, showToast, useForm } from 'olibia/client';

const schema = {
  amount: Forms.currency().min(1),
  installments: Forms.number().min(1).max(24)
};

export const PlanForm = () => {
  const { Form, CurrencyInput, NumberInput, SubmitButton, change, submit } = useForm(schema, { installments: 3 });

  return (
    <Stack>
      <Form
        onSubmit={async ({ amount, installments }) => {
          await showToast({ title: `Plan de ${installments} cuotas por ${amount}` });
        }}
      >
        <CurrencyInput name="amount" label="Saldo a repartir" />
        <NumberInput name="installments" label="Número de cuotas" />
        <SubmitButton label="Calcular plan" />
      </Form>
      {/* `change` pone un valor desde el código y `submit` envía el formulario. */}
      <Button
        onClick={() => {
          change('installments', 12);
          submit();
        }}
      >
        Calcular a 12 cuotas
      </Button>
    </Stack>
  );
};
