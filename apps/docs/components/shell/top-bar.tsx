'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import { RiArrowLeftLine, RiArrowRightLine } from '@remixicon/react';
import { CopyPage } from '@/components/shell/copy-page';
import { ThemeToggle } from '@/components/shell/theme-toggle';
import type { NavEntry } from '@/lib/navigation';
import type { NowPost } from '@/lib/now';
import { site, type Space, type SpaceArea } from '@/lib/site';

interface TopBarProps {
  pathname: string;
  /** La página abierta, si está en el menú. Sin ella es la portada (o una ruta que no existe). */
  entry: NavEntry | undefined;
  /** La sección abierta: su nombre es la miga de su portada. */
  space: Space;
  /** El área abierta, si la sección se divide en áreas: «Documentación / CRM». */
  area: SpaceArea | undefined;
  /** El artículo de «Ahora» abierto, si lo hay: «Ahora / Título». */
  post: NowPost | undefined;
}

/** La llamada a la acción: el botón primario que lleva al producto. */
export function CallToAction() {
  return (
    <a className="cta" href={site.cta.href} target="_blank" rel="noreferrer">
      {site.cta.label}
    </a>
  );
}

/**
 * Lo que se usa de la API de navegación del navegador: dice si en esta
 * pestaña hay una página del sitio antes o después de la actual. No está en
 * todos los navegadores.
 */
interface BrowserNavigation {
  canGoBack: boolean;
  canGoForward: boolean;
  addEventListener(type: 'currententrychange', listener: () => void): void;
  removeEventListener(type: 'currententrychange', listener: () => void): void;
}

const CAN_GO_BACK = 1;
const CAN_GO_FORWARD = 2;

function getBrowserNavigation(): BrowserNavigation | undefined {
  return (window as unknown as { navigation?: BrowserNavigation }).navigation;
}

function subscribeToHistory(onChange: () => void) {
  const navigation = getBrowserNavigation();
  if (!navigation) return () => {};
  navigation.addEventListener('currententrychange', onChange);
  return () => navigation.removeEventListener('currententrychange', onChange);
}

/** Hacia dónde se puede ir, como bits: sin la API no se sabe y no se promete nada. */
function readHistory(): number {
  const navigation = getBrowserNavigation();
  if (!navigation) return 0;
  return (navigation.canGoBack ? CAN_GO_BACK : 0) | (navigation.canGoForward ? CAN_GO_FORWARD : 0);
}

function readHistoryOnServer(): number {
  return 0;
}

/**
 * Atrás y adelante, fijas a la izquierda de las migas en todas las páginas.
 * Recorren el historial de la pestaña dentro del sitio. Si no hay una página
 * anterior (se llegó por un enlace directo), «Atrás» sube a `parentHref`: la
 * portada de la sección.
 */
function HistoryNav({ parentHref }: { parentHref: string | undefined }) {
  const router = useRouter();
  const history = useSyncExternalStore(subscribeToHistory, readHistory, readHistoryOnServer);
  const canGoBack = (history & CAN_GO_BACK) !== 0;
  const canGoForward = (history & CAN_GO_FORWARD) !== 0;

  const goBack = () => {
    if (canGoBack) router.back();
    else if (parentHref) router.push(parentHref);
  };

  return (
    <div className="history-nav" role="group" aria-label="Historial">
      <button
        type="button"
        className="history-button"
        aria-label="Atrás"
        title="Atrás"
        disabled={!canGoBack && !parentHref}
        onClick={goBack}
      >
        <RiArrowLeftLine size={16} aria-hidden />
      </button>
      <button
        type="button"
        className="history-button"
        aria-label="Adelante"
        title="Adelante"
        disabled={!canGoForward}
        onClick={() => router.forward()}
      >
        <RiArrowRightLine size={16} aria-hidden />
      </button>
    </div>
  );
}

/**
 * Barra superior del contenido: migas a la izquierda; a la derecha el tema,
 * «Copiar página» (no en la portada) y la llamada a la acción. Antes de las
 * migas van siempre atrás y adelante. En un artículo de «Ahora», la miga de
 * la sección devuelve a su portada.
 */
export function TopBar({ pathname, entry, space, area, post }: TopBarProps) {
  const isSpaceHome = pathname === space.href;
  const isAreaHome = area !== undefined && pathname === area.href;
  // Dentro de una sección: su nombre y, después de la barra, dónde se está.
  const child = isAreaHome ? area.title : post?.title;
  // La portada de la sección: la de su primera área, si se divide en áreas.
  const spaceHome = space.areas?.[0]?.href ?? space.href;

  return (
    <header className="topbar">
      <div className="topbar-lead">
        <HistoryNav parentHref={pathname === spaceHome ? undefined : spaceHome} />
        <nav className="crumbs" aria-label="Migas">
        {entry ? (
          <>
            <span className="crumbs-section">{entry.group}</span>
            <span className="crumbs-slash" aria-hidden>
              /
            </span>
            <span className="crumbs-page" aria-current="page">
              {entry.title}
            </span>
          </>
        ) : child ? (
          <>
            {post ? (
              <Link className="crumbs-section crumbs-link" href={space.href}>
                {space.title}
              </Link>
            ) : (
              <span className="crumbs-section">{space.title}</span>
            )}
            <span className="crumbs-slash" aria-hidden>
              /
            </span>
            <span className="crumbs-page" aria-current="page">
              {child}
            </span>
          </>
        ) : (
          <span className="crumbs-page" aria-current="page">
            {isSpaceHome ? space.title : 'Página no encontrada'}
          </span>
        )}
        </nav>
      </div>
      <div className="topbar-actions">
        <ThemeToggle />
        {entry ? <CopyPage key={pathname} pathname={pathname} /> : null}
        <CallToAction />
      </div>
    </header>
  );
}
