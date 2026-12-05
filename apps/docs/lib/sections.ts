/**
 * Si las secciones del pie de la barra lateral están minimizadas.
 *
 * El estado vive en un atributo de `<html>` (`data-sections="collapsed"`) y
 * se recuerda en el navegador. El CSS lee de ese atributo, y un script en el
 * `<head>` lo pone antes de pintar: así, quien las dejó minimizadas no las ve
 * abiertas un instante al cargar la página.
 */

/** La llave con la que se recuerda en el navegador. */
export const SECTIONS_STORAGE_KEY = 'olibia-docs-sections';

const ATTRIBUTE = 'data-sections';
const COLLAPSED = 'collapsed';
const CHANGE_EVENT = 'olibia:sections';

/** Corre antes de pintar, desde el `<head>`. Sin nada guardado, las secciones van abiertas. */
export const sectionsInitScript = `(function(){try{if(localStorage.getItem('${SECTIONS_STORAGE_KEY}')==='${COLLAPSED}')document.documentElement.setAttribute('${ATTRIBUTE}','${COLLAPSED}')}catch(e){}})()`;

export function readSectionsCollapsed(): boolean {
  return document.documentElement.getAttribute(ATTRIBUTE) === COLLAPSED;
}

/** En el servidor no se sabe: van abiertas, como para quien entra por primera vez. */
export function readSectionsCollapsedOnServer(): boolean {
  return false;
}

export function subscribeToSections(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}

export function setSectionsCollapsed(collapsed: boolean) {
  const root = document.documentElement;
  if (collapsed) root.setAttribute(ATTRIBUTE, COLLAPSED);
  else root.removeAttribute(ATTRIBUTE);
  try {
    localStorage.setItem(SECTIONS_STORAGE_KEY, collapsed ? COLLAPSED : 'open');
  } catch {
    // Sin almacenamiento (modo privado estricto) el estado dura lo que la visita.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}
