import { createMDX } from 'fumadocs-mdx/next';

const withMDX = createMDX();

/** @type {import('next').NextConfig} */
const config = {
  reactStrictMode: true,
  // Los builds de verificación pueden usar otra carpeta para no pisar el
  // `.next` de un servidor de desarrollo abierto: `NEXT_DIST_DIR=.next-check`.
  distDir: process.env.NEXT_DIST_DIR ?? '.next',
  // `next dev` escribe por su cuenta un AGENTS.md en inglés junto a la app.
  // El repo ya tiene sus reglas en CLAUDE.md: se apaga para que no aparezca.
  agentRules: false,
  // El indicador de desarrollo de Next cae justo sobre el pie de la barra lateral.
  devIndicators: false,
  experimental: { optimizePackageImports: ['@remixicon/react'], agentUpgrade: false },
  // Oli lee las páginas en el servidor, al responder: el despliegue tiene que
  // llevar los archivos del contenido junto a su ruta.
  outputFileTracingIncludes: { '/api/oli': ['./content/**/*'] },
  async headers() {
    return [
      {
        // El contrato OpenAPI (`public/openapi/`) es un archivo público. Un
        // editor de OpenAPI o un cliente de API que corre en el navegador lo
        // pide desde otro origen: sin este permiso, el navegador lo bloquea.
        source: '/openapi/:path*',
        headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }],
      },
    ];
  },
  async redirects() {
    return [
      // Documentación se divide en áreas (`spaces` en `lib/site.ts`): su
      // dirección lleva a la primera, General.
      { source: '/docs', destination: '/docs/general', permanent: false },
    ];
  },
  async rewrites() {
    return [
      // Cada página también se sirve como Markdown al sumar `.md` a su URL.
      // La portada no tiene nombre propio: su Markdown es `/index.md`.
      { source: '/index.md', destination: '/llms.mdx' },
      { source: '/:path*.md', destination: '/llms.mdx/:path*' },
    ];
  },
};

export default withMDX(config);
