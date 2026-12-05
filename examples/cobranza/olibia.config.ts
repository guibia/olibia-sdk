import { defineConfig } from 'olibia';

export default defineConfig({
  slug: 'cobranza',
  name: 'Cobranza',
  description: 'Seguimiento de cobro: cartera por etapa, acuerdos de pago y saldo de cada empresa',
  icon: { name: 'wallet', color: 'success' },

  // Lee y cambia negocios y empresas, siempre con los permisos de quien mira.
  scopes: ['records:read', 'records:write'],

  permittedHosts: {
    // La llamada firmada que trae el saldo de una empresa (src/lib/erp.ts).
    fetch: ['https://erp.example.com/api/'],
    images: [],
    // El enlace «Abrir en el ERP» del widget de saldo.
    links: ['https://erp.example.com/']
  },

  // La credencial del ERP se carga en Olibia. En desarrollo va en `.env.local`,
  // como `OLIBIA_CONNECTION_ERP=...`.
  connections: [{ key: 'erp', label: 'ERP', kind: 'secret', scope: 'workspace' }]
});
