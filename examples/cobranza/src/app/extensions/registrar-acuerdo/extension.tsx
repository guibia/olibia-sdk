import { Extensions } from 'olibia';
import { showDialog } from 'olibia/client';
import { AgreementDialog } from './agreement-dialog';

// Una acción en la ficha de un negocio. Abre un diálogo con un formulario.
export default Extensions.defineExtension({
  type: 'record-action',
  id: 'registrar-acuerdo',
  label: 'Registrar acuerdo de pago',
  icon: 'handCoin',
  objects: ['deal'],
  onTrigger: async ({ recordId }) => {
    // La acción termina cuando el diálogo se cierra.
    await showDialog({
      title: 'Registrar acuerdo de pago',
      size: 'small',
      Dialog: ({ hideDialog }) => <AgreementDialog recordId={recordId} hideDialog={hideDialog} />
    });
  }
});
