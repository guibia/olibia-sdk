import { Children, cloneElement, type CSSProperties, type ReactElement, type ReactNode, type SVGProps } from 'react';
import { cn } from '@/lib/cn';
import type { NowArt as NowArtName } from '@/lib/now';

/**
 * Los dibujos de las publicaciones de «Ahora»: ilustraciones de línea propias
 * del sitio, de 320 × 180. Cada una se dibuja una vez y se pinta dos veces:
 * en gris y, encima, con el degradado de las nubes, que aparece al pasar el
 * cursor por la tarjeta (`.now-art-tint` en `globals.css`).
 *
 * Una forma con `className="now-art-solid"` tapa lo que tiene detrás: lleva
 * de relleno el fondo del marco.
 */
const RULER_TICKS = Array.from({ length: 21 }, (_, index) => `M${40 + index * 12} 108v${index % 5 === 0 ? 10 : 5}`).join('');

const ART: Record<NowArtName, ReactElement<{ children: ReactNode }>> = {
  // Tres ventanas en abanico: las formas de construir.
  windows: (
    <>
      <rect className="now-art-solid" x="62" y="34" width="124" height="86" rx="8" />
      <path d="M62 52h124M74 43h8" />
      <rect className="now-art-solid" x="98" y="50" width="124" height="86" rx="8" />
      <path d="M98 68h124M110 59h8" />
      <rect className="now-art-solid" x="134" y="66" width="124" height="86" rx="8" />
      <path d="M134 84h124M146 75h8M146 100h52M146 114h88M146 126h64" />
      <rect x="214" y="94" width="32" height="12" rx="6" />
    </>
  ),
  // Una frase arriba, una pantalla abajo.
  prompt: (
    <>
      <rect x="72" y="26" width="176" height="30" rx="15" />
      <path d="M90 41h74M172 35v12" />
      <path d="M226 33l2.4 5.6 5.6 2.4-5.6 2.4-2.4 5.6-2.4-5.6-5.6-2.4 5.6-2.4z" />
      <path d="M160 62v12" strokeDasharray="2 4" />
      <rect x="66" y="80" width="188" height="76" rx="8" />
      <rect x="78" y="92" width="48" height="24" rx="4" />
      <rect x="136" y="92" width="48" height="24" rx="4" />
      <rect x="194" y="92" width="48" height="24" rx="4" />
      <path d="M78 128h164M78 140h164M86 104h20M144 104h26M202 104h16" />
    </>
  ),
  // A la izquierda la descripción; a la derecha, lo que Olibia pinta.
  blocks: (
    <>
      <path d="M46 58h46M58 74h58M58 90h40M70 106h46M58 122h28M46 138h20" />
      <path d="M136 98h36M164 90l8 8-8 8" />
      <rect x="190" y="42" width="94" height="112" rx="8" />
      <path d="M202 60h40M202 78h70M202 90h54" />
      <rect x="202" y="104" width="70" height="14" rx="4" />
      <rect x="202" y="128" width="42" height="16" rx="8" />
    </>
  ),
  // Un agente en el centro y sus herramientas alrededor.
  graph: (
    <>
      <path d="M96 62l44 20M224 62l-44 20M96 126l44-22M224 126l-44-22" />
      <path d="M160 112v22" strokeDasharray="2 4" />
      <circle className="now-art-solid" cx="160" cy="92" r="20" />
      <path d="M160 82l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" />
      <rect className="now-art-solid" x="66" y="42" width="30" height="30" rx="7" />
      <path d="M75 53l-4 4 4 4M87 53l4 4-4 4" />
      <rect className="now-art-solid" x="224" y="42" width="30" height="30" rx="7" />
      <path d="M232 52h14M232 57h14M232 62h8" />
      <rect className="now-art-solid" x="66" y="112" width="30" height="30" rx="7" />
      <path d="M74 131l5-6 4 3 5-7" />
      <rect className="now-art-solid" x="224" y="112" width="30" height="30" rx="7" />
      <path d="M233 127l4 4 8-8" />
      <rect className="now-art-solid" x="145" y="134" width="30" height="22" rx="6" />
      <path d="M153 145h14" />
    </>
  ),
  // La ficha de un registro con una tabla en su pestaña.
  table: (
    <>
      <rect x="56" y="28" width="208" height="124" rx="8" />
      <path d="M56 50h208M70 39h36" />
      <path d="M70 66h22M104 66h30M146 66h26" />
      <path d="M104 72h30" strokeWidth="2" />
      <path d="M56 78h208M56 96h208M56 114h208M56 132h208M124 78v74M194 78v74" />
      <path d="M70 87h30M138 87h36M208 87h24M70 105h40M138 105h24M208 105h36M70 123h24M138 123h44M208 123h18M70 141h36M138 141h30M208 141h28" />
    </>
  ),
  // Tres pasos: el comando, el código y la app andando.
  steps: (
    <>
      <path d="M100 82h32M188 82h32" strokeDasharray="2 4" />
      <circle cx="78" cy="82" r="22" />
      <path d="M70 75l7 7-7 7M81 90h8" />
      <circle cx="160" cy="82" r="22" />
      <path d="M155 72c-4 0-4 3-4 5s0 5-3 5c3 0 3 3 3 5s0 5 4 5M165 72c4 0 4 3 4 5s0 5 3 5c-3 0-3 3-3 5s0 5-4 5" />
      <circle cx="242" cy="82" r="22" />
      <path d="M232 83l7 7 13-14" />
      <path d="M62 124h32M144 124h32M226 124h32M70 136h16M150 136h20M232 136h20" />
    </>
  ),
  // Quien mira, el candado y los datos: una fila queda fuera de su alcance.
  lock: (
    <>
      <circle cx="66" cy="78" r="10" />
      <path d="M46 112c0-11 9-18 20-18s20 7 20 18" />
      <path d="M96 92h30" strokeDasharray="2 4" />
      <rect className="now-art-solid" x="134" y="80" width="52" height="42" rx="8" />
      <path d="M146 80V70a14 14 0 0 1 28 0v10" />
      <circle cx="160" cy="97" r="4" />
      <path d="M160 101v8" />
      <path d="M194 92h18M204 92V68h14M204 92v24h14" />
      <rect x="218" y="59" width="58" height="18" rx="5" />
      <rect x="218" y="83" width="58" height="18" rx="5" />
      <rect x="218" y="107" width="58" height="18" rx="5" strokeDasharray="3 4" />
      <path d="M228 68h26M228 92h34" />
    </>
  ),
  // Una regla de días con sus entregas y el rótulo de la que se lee.
  timeline: (
    <>
      <path d="M40 98h240" />
      <path d={RULER_TICKS} />
      <circle className="now-art-solid" cx="88" cy="98" r="5" />
      <circle className="now-art-solid" cx="224" cy="98" r="5" />
      <circle className="now-art-solid" cx="160" cy="98" r="7" />
      <circle cx="160" cy="98" r="2.5" />
      <path d="M160 80v10" />
      <rect x="112" y="54" width="96" height="26" rx="7" />
      <path d="M124 67h6M138 67h40M186 67h12" />
      <path d="M40 132h22M100 132h16M160 132h22M220 132h16" />
    </>
  ),
  // Una pregunta y su respuesta.
  chat: (
    <>
      <path d="M72 40h104a10 10 0 0 1 10 10v36a10 10 0 0 1-10 10H104l-16 14V96H72a10 10 0 0 1-10-10V50a10 10 0 0 1 10-10z" />
      <path d="M78 58h76M78 72h52" />
      <path
        className="now-art-solid"
        d="M144 84h104a10 10 0 0 1 10 10v36a10 10 0 0 1-10 10h-16v14l-16-14h-72a10 10 0 0 1-10-10V94a10 10 0 0 1 10-10z"
      />
      <path d="M150 102h88M150 116h64M150 128h40" />
    </>
  ),
};

/** El dibujo de una publicación, dentro del marco de su tarjeta. Es decorativo: el título dice de qué trata. */
export function NowArt({ name }: { name: NowArtName }) {
  const id = `now-art-${name}`;
  return (
    <svg className="now-art-svg" viewBox="0 0 320 180" aria-hidden focusable="false">
      <defs>
        <g id={id}>{ART[name]}</g>
      </defs>
      <use href={`#${id}`} className="now-art-base" />
      <use href={`#${id}`} className="now-art-tint" />
    </svg>
  );
}

type Shape = ReactElement<SVGProps<SVGElement>>;

/**
 * El mismo dibujo, en grande, para la portada del artículo: se traza solo al
 * abrir la página, una forma tras otra, con los colores del degradado de Olibia
 * (`.now-hero-svg` en `globals.css`). Las líneas punteadas no se trazan:
 * aparecen. Con movimiento reducido el dibujo está completo desde el inicio.
 */
export function NowHeroArt({ name }: { name: NowArtName }) {
  const shapes = Children.toArray(ART[name].props.children) as Shape[];
  return (
    <svg className="now-hero-svg" viewBox="0 0 320 180" aria-hidden focusable="false">
      {shapes.map((shape, index) => {
        const isDotted = shape.props.strokeDasharray !== undefined;
        return cloneElement(shape, {
          // Con el largo normalizado a 1, el trazo se anima igual en cualquier forma.
          ...(isDotted ? {} : { pathLength: 1 }),
          className: cn(shape.props.className, isDotted ? 'is-dotted' : 'is-drawn'),
          style: { '--n': index } as CSSProperties,
        });
      })}
    </svg>
  );
}
