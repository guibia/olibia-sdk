import { defineConfig } from 'olibia';

export default defineConfig({
  slug: 'sincronizador-erp',
  name: 'Sincronizador del ERP',
  description: 'Mantiene las empresas de Olibia al día con el ERP',
  icon: { name: 'refresh', color: 'feature' },

  // Lo que la app puede hacer con la API. Aquí no hay una persona que recortar:
  // la app puede exactamente esto, en todo el espacio.
  scopes: ['records:read', 'records:write'],

  // La app usa la API por su cuenta, desde su servidor.
  appToken: true
});
