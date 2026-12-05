import { defineConfig } from 'olibia';

// La configuración de la app. Son valores fijos: `olibia build` los copia al
// manifiesto, y quien administra los ve antes de instalar la app.
export default defineConfig({
  // Identifica la app. No cambia nunca.
  slug: '__APP_SLUG__',
  name: '__APP_NAME__',
  description: 'Corrige el nombre de una empresa y lista las empresas del espacio',
  icon: { name: 'building', color: 'feature' },

  // Los permisos que pide la app. Solo recortan lo que la persona ya puede:
  // nunca le dan acceso a algo que no tenía.
  scopes: ['records:read', 'records:write'],

  // A dónde puede salir la app: `https://host` o `https://host/prefijo`.
  permittedHosts: {
    fetch: [],
    images: [],
    links: []
  },

  // Las credenciales que necesita. El valor se carga en Olibia, nunca acá.
  connections: []
});
