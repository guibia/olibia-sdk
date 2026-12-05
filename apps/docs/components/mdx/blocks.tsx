import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { RiAddLine } from '@remixicon/react';
import { Icon, isIconName } from '@/components/icons';
import { site } from '@/lib/site';

/**
 * Si un enlace interno lleva a un archivo que el sitio sirve tal cual, como
 * `/openapi/olibia-v1.yaml`, y no a una página.
 */
function isFileLink(href: string): boolean {
  return href.startsWith('/') && /\.[a-z0-9]+$/i.test(href.split(/[?#]/)[0] ?? '');
}

/**
 * Un enlace del contenido: los internos navegan sin recargar; los externos
 * abren otra pestaña. Un archivo va como enlace común: `Link` lo bajaría por
 * adelantado, como si fuera una página.
 */
export function ContentLink({ href = '', children, ...props }: ComponentProps<'a'>) {
  if ((href.startsWith('/') && !isFileLink(href)) || href.startsWith('#')) {
    return (
      <Link href={href} {...props}>
        {children}
      </Link>
    );
  }
  const external = /^https?:\/\//.test(href);
  return (
    <a href={href} {...(external ? { target: '_blank', rel: 'noreferrer' } : {})} {...props}>
      {children}
    </a>
  );
}

type HeadingProps = ComponentProps<'h2'> & { as: 'h2' | 'h3' | 'h4' };

/** Un título con ancla: el propio título enlaza a su sección. */
export function Heading({ as: Tag, id, children, ...props }: HeadingProps) {
  return (
    <Tag id={id} {...props}>
      {id ? (
        <a href={`#${id}`} className="heading-anchor">
          {children}
        </a>
      ) : (
        children
      )}
    </Tag>
  );
}

/** Una tecla. Las combinaciones se escriben con una cajita por tecla: `<Kbd>Cmd</Kbd> <Kbd>K</Kbd>`. */
export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="kbd">{children}</kbd>;
}

/** Nota: una salvedad, nunca lo principal. Sin ícono ni color; puede llevar listas. */
export function Note({ children }: { children: ReactNode }) {
  return (
    <aside className="note" role="note">
      {children}
    </aside>
  );
}

/**
 * La nota de lo que todavía no está abierto. Solo existe mientras
 * `site.apiStatus` es `preview`: con `live` no se pinta (y `source.config.ts`
 * la quita de la página al compilar). Sin texto propio usa el de la API.
 */
export function PreviewNote({ children }: { children?: ReactNode }) {
  if (site.apiStatus !== 'preview') return null;
  return <Note>{children ?? <p>{site.previewNote}</p>}</Note>;
}

/** Pasos numerados: envuelve una lista ordenada escrita en Markdown. Solo cuando el orden importa. */
export function Steps({ children }: { children: ReactNode }) {
  return <div className="steps">{children}</div>;
}

/** Preguntas frecuentes: va al final de la página y envuelve varias `<Question>`. */
export function Faq({ children }: { children: ReactNode }) {
  return <div className="faq">{children}</div>;
}

/** Una pregunta que se despliega. */
export function Question({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="faq-item">
      <summary>
        <span>{title}</span>
        <RiAddLine size={16} aria-hidden />
      </summary>
      <div className="faq-answer">{children}</div>
    </details>
  );
}

/** Rejilla de tarjetas dentro de una página. `columns` es 3 por defecto. */
export function Cards({ columns = 3, children }: { columns?: 2 | 3; children: ReactNode }) {
  return (
    <div className="cards" data-columns={columns}>
      {children}
    </div>
  );
}

interface CardProps {
  title: string;
  href?: string;
  /** Un nombre de `components/icons.tsx`. */
  icon?: string;
  children?: ReactNode;
}

/** Una tarjeta: ícono, título y una línea de texto. Con `href` es un enlace. */
export function Card({ title, href, icon, children }: CardProps) {
  const content = (
    <>
      {icon && isIconName(icon) ? <Icon name={icon} filled /> : null}
      <span className="card-title">{title}</span>
      {children ? <span className="card-text">{children}</span> : null}
    </>
  );
  if (!href) return <div className="card">{content}</div>;
  return (
    <ContentLink href={href} className="card">
      {content}
    </ContentLink>
  );
}

interface HeroProps {
  /** Ruta de una imagen dentro de `public/` (`/images/acciones.png`). */
  src?: string;
  /** Qué muestra la imagen o la figura, para quien no la ve. */
  alt: string;
  caption?: string;
  /** En vez de `src`, una figura dibujada con componentes. */
  children?: ReactNode;
}

/** La imagen de portada de una página: va justo bajo el resumen, dentro de un marco. */
export function Hero({ src, alt, caption, children }: HeroProps) {
  return (
    <figure className="hero">
      <div className="hero-inner">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- las capturas se sirven tal cual desde public/
          <img src={src} alt={alt} loading="lazy" />
        ) : (
          <div role="img" aria-label={alt}>
            {children}
          </div>
        )}
      </div>
      {caption ? <figcaption>{caption}</figcaption> : null}
    </figure>
  );
}

/** Una tabla con desplazamiento propio: en pantallas angostas no empuja la página. */
export function Table(props: ComponentProps<'table'>) {
  return (
    <div className="table-wrap">
      <table {...props} />
    </div>
  );
}
