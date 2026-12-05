import { defineConfig } from 'olibia';

// La app de las muestras de la documentación. No se publica: existe para que
// `olibia validate` revise cada muestra igual que revisa una app.
export default defineConfig({
  slug: 'muestras',
  name: 'Muestras de la documentación',
  description: 'Las muestras de código de la documentación del SDK',
  icon: { name: 'bookOpen', color: 'feature' },
  scopes: ['records:read', 'records:write'],
  permittedHosts: {
    fetch: ['https://erp.example.com/api/'],
    images: ['https://cdn.example.com/'],
    links: ['https://erp.example.com/']
  },
  connections: [{ key: 'erp', label: 'ERP', kind: 'secret', scope: 'workspace' }]
});
