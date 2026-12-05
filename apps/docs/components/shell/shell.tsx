'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { OliProvider } from '@/components/oli/oli-provider';
import { Brand, Sidebar } from '@/components/shell/sidebar';
import { CallToAction, TopBar } from '@/components/shell/top-bar';
import { findNavEntry, toSlug } from '@/lib/navigation';
import { nowPostHref, type NowPost } from '@/lib/now';
import { findArea, findSpace } from '@/lib/site';

// El buscador trae su motor: se descarga aparte, sin frenar la carga de la página.
const SearchDialog = dynamic(() => import('@/components/search/search-dialog').then((mod) => mod.SearchDialog), {
  ssr: false,
});

/**
 * El armazón del sitio: barra lateral fija, barra superior y la columna del
 * contenido. Guarda lo único que es estado: si el menú de celular y el
 * buscador están abiertos.
 */
interface ShellProps {
  children: ReactNode;
  /** Las publicaciones de «Ahora»: para el menú de su sección y las migas de un artículo. */
  nowPosts: NowPost[];
}

export function Shell({ children, nowPosts }: ShellProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  // El diálogo se monta cuando el navegador queda libre (o al primer uso, si
  // llega antes) y queda montado: abrirlo es inmediato.
  const [searchLoaded, setSearchLoaded] = useState(false);
  // Cuenta cada pedido de abrir: si cerrar y abrir caen en el mismo instante,
  // `searchOpen` no cambia y el diálogo no se enteraría.
  const [searchRequest, setSearchRequest] = useState(0);

  const openSearch = useCallback(() => {
    setMenuOpen(false);
    setSearchLoaded(true);
    setSearchOpen(true);
    setSearchRequest((count) => count + 1);
  }, []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  // El buscador se monta cerrado cuando el navegador queda libre. Montarlo al
  // hacer clic costaba unos 360 ms: la descarga de su código y la pausa con que
  // React muestra lo que esperaba. Así el primer clic solo lo abre.
  useEffect(() => {
    const mount = () => setSearchLoaded(true);
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(mount, { timeout: 2000 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = window.setTimeout(mount, 1500);
    return () => window.clearTimeout(timer);
  }, []);

  // Cmd+K o Ctrl+K abre el buscador desde cualquier parte.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      openSearch();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openSearch]);

  // Con el panel abierto en celular, la página de atrás no se desplaza y
  // Escape lo cierra.
  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const space = findSpace(pathname);
  const area = findArea(space, pathname);
  const entry = findNavEntry(pathname);
  const post = nowPosts.find((item) => nowPostHref(item.slug) === pathname);

  return (
    <OliProvider page={entry ? pathname : undefined}>
      <Sidebar
        current={toSlug(pathname)}
        space={space}
        area={area}
        nowPosts={nowPosts}
        open={menuOpen}
        onClose={closeMenu}
        onOpenSearch={openSearch}
      />
      {menuOpen ? <div className="sidebar-scrim" onClick={closeMenu} aria-hidden /> : null}

      <div className="main">
        <header className="mobile-head">
          <Brand />
          <div className="mobile-head-actions">
            <CallToAction />
            <button
              type="button"
              className="mobile-menu-button"
              aria-label="Abrir el menú"
              aria-controls="sidebar"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
                <path d="M1 4.5h14M1 11.5h14" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        </header>

        <TopBar pathname={pathname} entry={entry} space={space} area={area} post={post} />

        <main id="content" className="page">
          {children}
        </main>
      </div>

      {searchLoaded ? <SearchDialog open={searchOpen} request={searchRequest} onClose={closeSearch} /> : null}
    </OliProvider>
  );
}
