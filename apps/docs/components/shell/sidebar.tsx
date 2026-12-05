'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { RiArrowDownSLine, RiArrowRightSLine, RiCloseLine, RiSearchLine } from '@remixicon/react';
import { ProductDot } from '@/components/changelog/product-dot';
import { Icon } from '@/components/icons';
import { OlibiaMark } from '@/components/olibia-mark';
import { changelog, formatDate } from '@/lib/changelog';
import { cn } from '@/lib/cn';
import { navigation, type NavItem } from '@/lib/navigation';
import { nowPostHref, type NowPost } from '@/lib/now';
import {
  readSectionsCollapsed,
  readSectionsCollapsedOnServer,
  setSectionsCollapsed,
  subscribeToSections,
} from '@/lib/sections';
import { site, spaces, supportLink, type Space, type SpaceArea } from '@/lib/site';

interface SidebarProps {
  /** El slug de la página abierta (`sdk/cli`), vacío en la portada. */
  current: string;
  /** La sección abierta: decide qué menú se ve arriba. */
  space: Space;
  /** El área abierta, si la sección se divide en áreas (Documentación). */
  area: SpaceArea | undefined;
  /** Las publicaciones de «Ahora»: son el menú de esa sección. */
  nowPosts: NowPost[];
  /** En celular la barra es un panel: `open` lo muestra. */
  open: boolean;
  onClose: () => void;
  onOpenSearch: () => void;
}

/** El isotipo, la línea y «Docs»: enlazan a la portada. */
export function Brand({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link href="/" className="brand" aria-label={`${site.title}: inicio`} onClick={onNavigate}>
      <OlibiaMark className="brand-mark" />
      <span className="brand-divider" aria-hidden />
      <span className="brand-name">{site.name}</span>
    </Link>
  );
}

/**
 * Línea de árbol de una subpágina: la vertical a 30 px y un codo hacia el
 * texto. En la última fila la vertical termina donde nace el codo.
 */
function TreeLine({ last }: { last: boolean }) {
  return (
    <svg className="nav-tree" width="12" height="33" viewBox="0 0 12 33" fill="none" aria-hidden>
      <path d={last ? 'M0.5 0V9.5' : 'M0.5 0V33'} />
      <path d="M0.5 9.5Q0.5 11.5 2.5 12.5L10.5 16.5" />
    </svg>
  );
}

function NavEntry({ item, current, onNavigate }: { item: NavItem; current: string; onNavigate: () => void }) {
  const isCurrent = current === item.slug;
  const children = item.children ?? [];
  const isOpen = isCurrent || children.some((child) => child.slug === current);

  return (
    <li>
      <Link
        href={`/${item.slug}`}
        className={cn('nav-item', isOpen && 'is-open')}
        aria-current={isCurrent ? 'page' : undefined}
        onClick={onNavigate}
      >
        <Icon name={item.icon} filled={isOpen} />
        <span>{item.title}</span>
      </Link>
      {isOpen && children.length > 0 ? (
        <ul className="nav-sub">
          {children.map((child, index) => (
            <li key={child.slug}>
              <Link
                href={`/${child.slug}`}
                className="nav-subitem"
                aria-current={current === child.slug ? 'page' : undefined}
                onClick={onNavigate}
              >
                <TreeLine last={index === children.length - 1} />
                <span>{child.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/**
 * El turno de una fila en la entrada del menú: al cambiar de sección las
 * filas bajan una tras otra (`.menu-row` en `globals.css`).
 */
function rowOrder(index: number): CSSProperties {
  return { '--i': index } as CSSProperties;
}

/** El menú de Developers: los grupos y las páginas de `lib/navigation.ts`. */
function PagesMenu({ current, onNavigate }: { current: string; onNavigate: () => void }) {
  return (
    <>
      {navigation.map((group, index) => (
        <section key={group.title} className="nav-group menu-row" style={rowOrder(index)}>
          <h2 className="nav-label">{group.title}</h2>
          <ul>
            {group.items.map((item) => (
              <NavEntry key={item.slug} item={item} current={current} onNavigate={onNavigate} />
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

interface AreasMenuProps {
  space: Space;
  areas: SpaceArea[];
  area: SpaceArea | undefined;
  onNavigate: () => void;
}

/**
 * El menú de una sección con áreas (Documentación): el nombre de la sección
 * y una fila por área. La abierta va marcada: así se ve en cuál se está.
 */
function AreasMenu({ space, areas, area, onNavigate }: AreasMenuProps) {
  return (
    <section className="nav-group">
      <h2 className="nav-label menu-row" style={rowOrder(0)}>
        {space.title}
      </h2>
      <ul>
        {areas.map((item, index) => {
          const isCurrent = item.key === area?.key;
          return (
            <li key={item.key} className="menu-row" style={rowOrder(index + 1)}>
              <Link
                href={item.href}
                className={cn('nav-item', isCurrent && 'is-open')}
                aria-current={isCurrent ? 'page' : undefined}
                onClick={onNavigate}
              >
                <Icon name={item.icon} filled={isCurrent} />
                <span>{item.title}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * El menú del changelog: una fila por entrega, con el color de su producto.
 * Son anclas de la misma página, por eso van como enlaces simples.
 */
function ReleasesMenu({ space, onNavigate }: { space: Space; onNavigate: () => void }) {
  return (
    <section className="nav-group">
      <h2 className="nav-label menu-row" style={rowOrder(0)}>
        {space.title}
      </h2>
      <ul>
        {changelog.map((entry, index) => (
          <li key={entry.date} className="menu-row" style={rowOrder(index + 1)}>
            <a href={`#${entry.date}`} className="nav-release" onClick={onNavigate}>
              <ProductDot products={entry.products} />
              <span className="nav-release-text">
                <span className="nav-release-title">{entry.title}</span>
                <span className="nav-release-date">{formatDate(entry.date)}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface PostsMenuProps {
  space: Space;
  posts: NowPost[];
  current: string;
  onNavigate: () => void;
}

/**
 * El menú de «Ahora»: la portada de la sección y una fila por publicación,
 * con su fecha. La abierta va marcada.
 */
function PostsMenu({ space, posts, current, onNavigate }: PostsMenuProps) {
  const isHome = `/${current}` === space.href;
  return (
    <>
      <section className="nav-group">
        <ul>
          <li className="menu-row" style={rowOrder(0)}>
            <Link
              href={space.href}
              className={cn('nav-item', isHome && 'is-open')}
              aria-current={isHome ? 'page' : undefined}
              onClick={onNavigate}
            >
              <Icon name={space.icon} filled={isHome} />
              <span>Todo</span>
            </Link>
          </li>
        </ul>
      </section>
      <section className="nav-group">
        <h2 className="nav-label menu-row" style={rowOrder(1)}>
          Publicaciones
        </h2>
        <ul>
          {posts.map((post, index) => {
            const href = nowPostHref(post.slug);
            return (
              <li key={post.slug} className="menu-row" style={rowOrder(index + 2)}>
                <Link
                  href={href}
                  className="nav-post"
                  aria-current={`/${current}` === href ? 'page' : undefined}
                  onClick={onNavigate}
                >
                  <span className="nav-release-title">{post.title}</span>
                  <span className="nav-release-date">{formatDate(post.date)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

/** El menú de una sección de una sola página: su nombre y una línea. */
function IntroMenu({ title, text }: { title: string; text: string }) {
  return (
    <div className="sidebar-empty menu-row" style={rowOrder(0)}>
      <p className="sidebar-empty-title">{title}</p>
      <p className="sidebar-empty-text">{text}</p>
    </div>
  );
}

interface SpaceMenuProps {
  current: string;
  space: Space;
  area: SpaceArea | undefined;
  nowPosts: NowPost[];
  onNavigate: () => void;
}

/** El menú de arriba: cada sección tiene el suyo. */
function SpaceMenu({ current, space, area, nowPosts, onNavigate }: SpaceMenuProps) {
  if (space.areas?.length) {
    return <AreasMenu space={space} areas={space.areas} area={area} onNavigate={onNavigate} />;
  }
  if (space.key === 'developers') return <PagesMenu current={current} onNavigate={onNavigate} />;
  if (space.key === 'changelog') return <ReleasesMenu space={space} onNavigate={onNavigate} />;
  if (space.key === 'now') return <PostsMenu space={space} posts={nowPosts} current={current} onNavigate={onNavigate} />;
  return <IntroMenu title={space.title} text={space.ready ? space.summary : 'Esta sección llega pronto.'} />;
}

const SECTIONS_LIST_ID = 'sidebar-sections';

/**
 * Pie de la barra lateral: las secciones y soporte. Elegir una sección cambia
 * el menú de arriba, que baja animado; la sección abierta va en primario.
 * Documentación, la única con áreas, lleva una flecha y abre la primera.
 *
 * La lista se puede minimizar con la fila de arriba. Minimizada, esa fila
 * muestra la sección en la que se está. El estado se recuerda en el navegador
 * (`lib/sections.ts`).
 */
function SpaceSwitcher({ space, onNavigate }: { space: Space; onNavigate: () => void }) {
  const isExternal = supportLink.href.startsWith('http');
  const collapsed = useSyncExternalStore(subscribeToSections, readSectionsCollapsed, readSectionsCollapsedOnServer);
  return (
    <nav className="sidebar-foot" aria-label="Secciones">
      {/* Qué texto se ve en la fila lo decide el CSS con el atributo de `<html>`,
          no este estado: así, al cargar la página no cambia a la vista. */}
      <button
        type="button"
        className="foot-toggle"
        aria-expanded={!collapsed}
        aria-controls={SECTIONS_LIST_ID}
        aria-label={collapsed ? `Mostrar las secciones. Estás en ${space.title}` : 'Minimizar las secciones'}
        title={collapsed ? 'Mostrar las secciones' : 'Minimizar'}
        onClick={() => setSectionsCollapsed(!collapsed)}
      >
        <span className="foot-toggle-text" aria-hidden>
          <span className="foot-toggle-label">Secciones</span>
          <span className="foot-toggle-current">
            <Icon name={space.icon} filled />
            <span>{space.title}</span>
          </span>
        </span>
        <RiArrowDownSLine size={16} className="foot-toggle-chevron" aria-hidden />
      </button>
      <div id={SECTIONS_LIST_ID} className="foot-list" inert={collapsed}>
        <ul>
          {spaces.map((item) => {
            const isCurrent = item.key === space.key;
            const firstArea = item.areas?.[0];
            return (
              <li key={item.key}>
                <Link
                  href={firstArea?.href ?? item.href}
                  className={cn('foot-link', isCurrent && 'is-current')}
                  aria-current={isCurrent ? 'true' : undefined}
                  onClick={onNavigate}
                >
                  <Icon name={item.icon} filled={isCurrent} />
                  <span>{item.title}</span>
                  {firstArea ? <RiArrowRightSLine size={16} className="foot-chevron" aria-hidden /> : null}
                </Link>
              </li>
            );
          })}
          <li>
            <a
              href={supportLink.href}
              className="foot-link"
              {...(isExternal ? { target: '_blank', rel: 'noreferrer' } : {})}
            >
              <Icon name={supportLink.icon} />
              <span>{supportLink.title}</span>
            </a>
          </li>
        </ul>
      </div>
    </nav>
  );
}

export function Sidebar({ current, space, area, nowPosts, open, onClose, onOpenSearch }: SidebarProps) {
  const scrollRef = useRef<HTMLElement>(null);
  // El menú baja animado solo cuando se cambia de sección durante la visita:
  // en la primera carga aparece quieto.
  const [shownSpace, setShownSpace] = useState(space.key);
  const [animate, setAnimate] = useState(false);
  if (space.key !== shownSpace) {
    setShownSpace(space.key);
    setAnimate(true);
  }

  // Si la página abierta queda fuera de la vista (o bajo el degradado del
  // final), la lista se desplaza hasta mostrarla.
  useEffect(() => {
    const scroller = scrollRef.current;
    const active = scroller?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!scroller || !active) return;
    const top = active.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
    const bottom = top + active.offsetHeight;
    const viewTop = scroller.scrollTop;
    const viewBottom = viewTop + scroller.clientHeight - 72;
    if (top < viewTop || bottom > viewBottom) {
      scroller.scrollTop = Math.max(0, top - scroller.clientHeight / 3);
    }
  }, [current]);

  return (
    <aside id="sidebar" className={cn('sidebar', open && 'is-open')} aria-label="Menú de la documentación">
      <div className="sidebar-head">
        <Brand onNavigate={onClose} />
        <div className="sidebar-head-actions">
          <button type="button" className="icon-button" onClick={onOpenSearch} aria-label="Buscar" title="Buscar">
            <RiSearchLine size={14} aria-hidden />
          </button>
          <button type="button" className="icon-button sidebar-close" onClick={onClose} aria-label="Cerrar el menú">
            <RiCloseLine size={16} aria-hidden />
          </button>
        </div>
      </div>

      <div className="sidebar-body">
        <nav ref={scrollRef} className="sidebar-scroll" aria-label={`Menú de ${space.title}`}>
          {/* La clave vuelve a montar el menú al cambiar de sección: así corre su entrada. */}
          <div key={space.key} className="sidebar-menu" data-animate={animate ? 'true' : undefined}>
            <SpaceMenu current={current} space={space} area={area} nowPosts={nowPosts} onNavigate={onClose} />
          </div>
        </nav>
        <div className="sidebar-fade" aria-hidden />
      </div>

      <SpaceSwitcher space={space} onNavigate={onClose} />
    </aside>
  );
}
