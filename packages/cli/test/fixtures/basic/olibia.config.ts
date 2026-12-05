import { defineConfig } from 'olibia';

export default defineConfig({
  name: 'Cobros',
  description: 'Saldo y gestión de cobro de cada empresa',
  icon: { name: 'wallet', color: 'green' },
  scopes: ['records:read', 'records:write'],
  permittedHosts: {
    fetch: ['https://erp.example.com/api/'],
    images: ['https://cdn.example.com'],
    links: ['https://erp.example.com']
  },
  connections: [{ key: 'erp', label: 'ERP', kind: 'secret', scope: 'workspace' }]
});
