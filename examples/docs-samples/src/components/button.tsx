import { Button, Stack, confirm, refresh, showToast } from 'olibia/client';

export const ButtonSample = () => (
  <Stack direction="row" gap="small">
    <Button icon="refresh" onClick={() => refresh()}>
      Actualizar cifras
    </Button>
    <Button
      emphasis="tertiary"
      destructive
      onClick={async () => {
        const accepted = await confirm({
          title: 'Quitar el acuerdo de pago',
          confirmLabel: 'Quitar acuerdo',
          confirmVariant: 'destructive'
        });
        if (accepted) await showToast({ title: 'Acuerdo quitado' });
      }}
    >
      Quitar acuerdo
    </Button>
  </Stack>
);
