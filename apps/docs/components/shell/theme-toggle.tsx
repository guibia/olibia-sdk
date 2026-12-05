'use client';

import { RiMoonLine, RiSunLine } from '@remixicon/react';

/** La llave con la que el tema se recuerda en el navegador. */
export const THEME_STORAGE_KEY = 'olibia-docs-theme';

/**
 * Corre antes de pintar, desde el `<head>`: pone el tema guardado en `<html>`
 * para que la página no parpadee al cargar. Sin nada guardado, claro, como
 * Olibia.
 */
export const themeInitScript = `(function(){var t='light';try{if(localStorage.getItem('${THEME_STORAGE_KEY}')==='dark')t='dark'}catch(e){}document.documentElement.setAttribute('data-theme',t)})()`;

/**
 * Cambia entre oscuro y claro. El tema vive en `data-theme` de `<html>`, así
 * que el botón no guarda estado: qué ícono se ve lo decide el CSS.
 */
export function ThemeToggle() {
  const toggle = () => {
    const root = document.documentElement;
    const next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    root.setAttribute('data-theme', next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Sin almacenamiento (modo privado estricto) el tema dura lo que la visita.
    }
  };

  return (
    <button type="button" className="icon-button" onClick={toggle} aria-label="Cambiar el tema" title="Cambiar el tema">
      <RiSunLine size={16} className="theme-sun" aria-hidden />
      <RiMoonLine size={16} className="theme-moon" aria-hidden />
    </button>
  );
}
