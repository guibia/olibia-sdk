import { defineConfig } from 'olibia';

export default defineConfig({
  slug: 'collections',
  name: 'Collections',
  description: 'Follow up overdue invoices',
  icon: { name: 'rocket', color: 'success' },
  scopes: ['records:read', 'records:write'],
  permittedHosts: {
    fetch: ['https://api.example.com/collections'],
    images: ['https://cdn.example.com'],
    links: ['https://docs.example.com']
  },
  connections: [{ key: 'billing', label: 'Billing system', kind: 'secret', scope: 'workspace' }]
});

defineConfig({
  slug: 'collections',
  name: 'Collections',
  // @ts-expect-error a scope is `resource:action`
  scopes: ['records']
});

defineConfig({
  slug: 'collections',
  name: 'Collections',
  // @ts-expect-error the icon has to be one of the design system
  icon: { name: 'not-an-icon' }
});
