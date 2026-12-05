import { Extensions } from 'olibia';
import { Destinations, navigate } from 'olibia/client';

// Un comando general del buscador: lleva a la página de la app desde cualquier lado.
export default Extensions.defineExtension({
  type: 'command',
  id: 'abrir-cobranza',
  label: 'Abrir el resumen de cobranza',
  icon: 'wallet',
  onTrigger: async () => {
    await navigate(Destinations.appPage('resumen'));
  }
});
