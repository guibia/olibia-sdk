import { Button, Stack, Typography, alert, confirm, showDialog, showToast, type DialogProps } from 'olibia/client';

// El contenido de un diálogo es un componente. Recibe `hideDialog` para cerrarse.
const SummaryDialog = ({ hideDialog }: DialogProps) => (
  <Stack>
    <Typography.Body>El acuerdo quedó registrado con 3 cuotas mensuales.</Typography.Body>
    <Button emphasis="primary" onClick={hideDialog}>
      Cerrar resumen
    </Button>
  </Stack>
);

/** Abre el diálogo. La promesa se cumple cuando se cierra. */
export const openSummary = (): Promise<void> =>
  showDialog({ title: 'Resumen del acuerdo', size: 'medium', Dialog: SummaryDialog });

/** Pide confirmación antes de un paso que no se deshace. */
export const removeAgreement = async (): Promise<boolean> => {
  const accepted = await confirm({
    title: 'Quitar el acuerdo de pago',
    text: 'El negocio vuelve a su monto original.',
    confirmLabel: 'Quitar acuerdo',
    cancelLabel: 'Conservar acuerdo',
    confirmVariant: 'destructive'
  });
  if (!accepted) return false;
  await showToast({ title: 'Acuerdo quitado', variant: 'success' });
  return true;
};

/** Un mensaje que la persona tiene que cerrar. */
export const warnMissingBalance = (): Promise<void> =>
  alert({
    title: 'Falta el saldo de la empresa',
    text: 'Pide el saldo al ERP antes de registrar un acuerdo.',
    okLabel: 'Entendido'
  });
