import { defineCollections, defineConfig, defineDocs } from 'fumadocs-mdx/config';
import { rehypeCodeDefaultOptions } from 'fumadocs-core/mdx-plugins';
import { pageSchema } from 'fumadocs-core/source/schema';
import { z } from 'zod';
import { NOW_ARTS, NOW_CATEGORY_KEYS } from './lib/now';
import { site } from './lib/site';

// Cada página lleva título y una descripción de una sola frase: es el
// resumen que se pinta bajo el título, lo que lee el buscador y la línea de
// `llms.txt`. Sin descripción, el build falla.
const schema = pageSchema.extend({
  description: z.string().min(1),
  /** Un texto más corto para las tarjetas de la portada. Sin él se usa la descripción. */
  short: z.string().optional(),
  /**
   * La página todavía no está escrita: solo dice qué va a cubrir. No sale en
   * las tarjetas de la portada ni en `llms-full.txt`. Se quita al escribirla.
   */
  pending: z.boolean().optional(),
  /**
   * La página la genera `pnpm --filter docs gen:api` a partir del contrato de
   * la API: el valor es el nombre de sus datos en `lib/api/generated/tags/`.
   */
  reference: z.string().optional(),
});

export const docs = defineDocs({
  dir: 'content/docs',
  docs: { schema },
});

// Una publicación de «Ahora»: un archivo por artículo en `content/now/`. El
// nombre del archivo es su dirección (`content/now/mi-articulo.mdx` es
// `/now/mi-articulo`). Sin alguno de estos datos, el build falla.
const postSchema = z.object({
  title: z.string().min(1),
  /** Una o dos líneas: salen en la tarjeta y bajo el título del artículo. */
  summary: z.string().min(1),
  category: z.enum(NOW_CATEGORY_KEYS),
  /** Quién firma. Un equipo, no una persona. */
  author: z.string().min(1),
  /** La fecha, entre comillas para que YAML no la convierta: `'2026-12-03'`. */
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** El dibujo de la tarjeta y de la portada del artículo (`components/now/now-art.tsx`). */
  art: z.enum(NOW_ARTS),
  /** Dónde seguir leyendo en la documentación. */
  docs: z.object({ label: z.string().min(1), href: z.string().startsWith('/') }).optional(),
});

export const posts = defineCollections({
  type: 'doc',
  dir: 'content/now',
  schema: postSchema,
});

interface MdxNode {
  type: string;
  name?: string | null;
  children?: MdxNode[];
}

/**
 * Con `site.apiStatus` en `live`, quita cada `<PreviewNote>` de la página
 * antes de compilarla: así tampoco llega al índice del buscador.
 */
function remarkPreviewNote() {
  const strip = (node: MdxNode): void => {
    if (!node.children) return;
    node.children = node.children.filter(
      (child) => !(child.type === 'mdxJsxFlowElement' && child.name === 'PreviewNote'),
    );
    node.children.forEach(strip);
  };
  return (tree: MdxNode): void => {
    if (site.apiStatus === 'live') strip(tree);
  };
}

export default defineConfig({
  mdxOptions: {
    // Va primero: lo que sigue (el índice de la página, el del buscador) ya no ve las notas.
    remarkPlugins: (plugins) => [remarkPreviewNote, ...plugins],
    rehypeCodeOptions: {
      themes: { light: 'github-light-default', dark: 'github-dark-default' },
      // El bloque de código pinta su propia pestaña: no hace falta el ícono.
      icon: false,
      transformers: [
        ...(rehypeCodeDefaultOptions.transformers ?? []),
        {
          // Deja el lenguaje en el `<pre>` para rotular la pestaña del bloque.
          name: 'olibia:language',
          pre(node) {
            node.properties['data-language'] = this.options.lang;
          },
        },
      ],
    },
  },
});
