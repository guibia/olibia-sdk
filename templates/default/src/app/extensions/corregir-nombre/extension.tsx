import { Extensions } from 'olibia';
import { showDialog } from 'olibia/client';
import { RenameDialog } from './rename-dialog';

// Una acción en la ficha de una empresa. `type` e `id` van como textos
// literales: `olibia build` los lee sin ejecutar el código.
export default Extensions.defineExtension({
  type: 'record-action',
  id: 'corregir-nombre',
  label: 'Corregir nombre',
  icon: 'pencil',
  objects: ['company'],
  onTrigger: async ({ recordId, object }) => {
    // La promesa se cumple cuando el diálogo se cierra: ahí termina la acción.
    await showDialog({
      title: 'Corregir nombre',
      size: 'small',
      Dialog: ({ hideDialog }) => <RenameDialog object={object} recordId={recordId} hideDialog={hideDialog} />
    });
  }
});
