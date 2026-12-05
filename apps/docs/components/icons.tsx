import {
  RiBarChartBoxFill,
  RiBarChartBoxLine,
  RiBookOpenFill,
  RiBookOpenLine,
  RiBox3Fill,
  RiBox3Line,
  RiBracesFill,
  RiBracesLine,
  RiChat1Fill,
  RiChat1Line,
  RiChatAiFill,
  RiChatAiLine,
  RiCodeSSlashFill,
  RiCodeSSlashLine,
  RiCompass3Fill,
  RiCompass3Line,
  RiContactsBook2Fill,
  RiContactsBook2Line,
  RiCpuFill,
  RiCpuLine,
  RiDatabase2Fill,
  RiDatabase2Line,
  RiFileList2Fill,
  RiFileList2Line,
  RiFilter3Fill,
  RiFilter3Line,
  RiFlashlightFill,
  RiFlashlightLine,
  RiFolder3Fill,
  RiFolder3Line,
  RiGithubFill,
  RiGithubLine,
  RiGraduationCapFill,
  RiGraduationCapLine,
  RiHistoryFill,
  RiHistoryLine,
  RiKey2Fill,
  RiKey2Line,
  RiLayoutMasonryFill,
  RiLayoutMasonryLine,
  RiLockFill,
  RiLockLine,
  RiLoopLeftFill,
  RiLoopLeftLine,
  RiMegaphoneFill,
  RiMegaphoneLine,
  RiNewspaperFill,
  RiNewspaperLine,
  RiNotification3Fill,
  RiNotification3Line,
  RiPlayCircleFill,
  RiPlayCircleLine,
  RiPlugFill,
  RiPlugLine,
  RiPriceTag3Fill,
  RiPriceTag3Line,
  RiRobot2Fill,
  RiRobot2Line,
  RiRocketFill,
  RiRocketLine,
  RiRulerFill,
  RiRulerLine,
  RiServerFill,
  RiServerLine,
  RiShapesFill,
  RiShapesLine,
  RiShieldCheckFill,
  RiShieldCheckLine,
  RiSparkling2Fill,
  RiSparkling2Line,
  RiStackFill,
  RiStackLine,
  RiSurveyFill,
  RiSurveyLine,
  RiTableFill,
  RiTableLine,
  RiTerminalBoxFill,
  RiTerminalBoxLine,
  RiUploadCloud2Fill,
  RiUploadCloud2Line,
  RiWebhookFill,
  RiWebhookLine,
  RiWindowFill,
  RiWindowLine,
  type RemixiconComponentType,
} from '@remixicon/react';

/**
 * Los íconos del menú y de las tarjetas, por nombre. Cada uno tiene dos
 * dibujos: de línea (en reposo) y relleno (la página activa).
 *
 * Para sumar uno: importa su par `Line` y `Fill` de `@remixicon/react` y
 * agrégalo aquí con un nombre corto en inglés.
 */
const ICONS = {
  bell: [RiNotification3Line, RiNotification3Fill],
  bolt: [RiFlashlightLine, RiFlashlightFill],
  book: [RiBookOpenLine, RiBookOpenFill],
  box: [RiBox3Line, RiBox3Fill],
  braces: [RiBracesLine, RiBracesFill],
  chart: [RiBarChartBoxLine, RiBarChartBoxFill],
  chat: [RiChatAiLine, RiChatAiFill],
  code: [RiCodeSSlashLine, RiCodeSSlashFill],
  compass: [RiCompass3Line, RiCompass3Fill],
  contacts: [RiContactsBook2Line, RiContactsBook2Fill],
  cpu: [RiCpuLine, RiCpuFill],
  database: [RiDatabase2Line, RiDatabase2Fill],
  docs: [RiFileList2Line, RiFileList2Fill],
  filter: [RiFilter3Line, RiFilter3Fill],
  folder: [RiFolder3Line, RiFolder3Fill],
  form: [RiSurveyLine, RiSurveyFill],
  github: [RiGithubLine, RiGithubFill],
  graduation: [RiGraduationCapLine, RiGraduationCapFill],
  history: [RiHistoryLine, RiHistoryFill],
  key: [RiKey2Line, RiKey2Fill],
  layout: [RiLayoutMasonryLine, RiLayoutMasonryFill],
  lock: [RiLockLine, RiLockFill],
  loop: [RiLoopLeftLine, RiLoopLeftFill],
  megaphone: [RiMegaphoneLine, RiMegaphoneFill],
  news: [RiNewspaperLine, RiNewspaperFill],
  play: [RiPlayCircleLine, RiPlayCircleFill],
  plug: [RiPlugLine, RiPlugFill],
  robot: [RiRobot2Line, RiRobot2Fill],
  rocket: [RiRocketLine, RiRocketFill],
  ruler: [RiRulerLine, RiRulerFill],
  server: [RiServerLine, RiServerFill],
  shapes: [RiShapesLine, RiShapesFill],
  shield: [RiShieldCheckLine, RiShieldCheckFill],
  sparkle: [RiSparkling2Line, RiSparkling2Fill],
  stack: [RiStackLine, RiStackFill],
  support: [RiChat1Line, RiChat1Fill],
  table: [RiTableLine, RiTableFill],
  tag: [RiPriceTag3Line, RiPriceTag3Fill],
  terminal: [RiTerminalBoxLine, RiTerminalBoxFill],
  upload: [RiUploadCloud2Line, RiUploadCloud2Fill],
  webhook: [RiWebhookLine, RiWebhookFill],
  window: [RiWindowLine, RiWindowFill],
} satisfies Record<string, [RemixiconComponentType, RemixiconComponentType]>;

export type IconName = keyof typeof ICONS;

export function isIconName(value: string): value is IconName {
  return value in ICONS;
}

interface IconProps {
  name: IconName;
  /** Lado del ícono en píxeles. En el menú, 16; en las tarjetas de la portada, 20. */
  size?: number;
  /** Dibujo relleno: marca la página activa. */
  filled?: boolean;
  className?: string;
}

export function Icon({ name, size = 16, filled = false, className }: IconProps) {
  const [Line, Fill] = ICONS[name];
  const Glyph = filled ? Fill : Line;
  return <Glyph size={size} className={className} aria-hidden />;
}

/** Id del degradado con el que se pintan los íconos del contenido (ver `IconTintDefs`). */
export const ICON_TINT_ID = 'icon-tint';
export const ART_TINT_ID = 'art-tint';

/**
 * El relleno del contenido: el degradado principal de Olibia en miniatura.
 * Un fondo celeste y, encima, sus manchas: coral y durazno abajo a la
 * izquierda, rosa a la derecha y un toque índigo. Se dibuja una sola vez en
 * el layout y el CSS lo usa con `url(#...)`. Los colores salen de variables
 * de `globals.css`, una por tema. No se oculta con `display: none` porque así
 * el navegador deja de pintarlo.
 *
 * - `icon-tint` rellena los íconos: se mide contra la caja de cada ícono.
 * - `art-tint` traza los dibujos de línea de «Ahora» (320 × 180): se mide en
 *   las unidades del dibujo, porque un trazo recto no tiene caja y un relleno
 *   medido contra ella no se pinta.
 */

/** Las manchas: dónde va el centro de cada una (en fracciones de la caja), su radio y cuánto cubre. */
const TINT_BLOBS = [
  { tone: 'coral', cx: 0.2, cy: 1.05, r: 0.8, opacity: 1 },
  { tone: 'pink', cx: 1.05, cy: 0.55, r: 0.75, opacity: 1 },
  { tone: 'indigo', cx: 0.7, cy: 0.72, r: 0.3, opacity: 0.85 },
  { tone: 'peach', cx: 0, cy: 1.1, r: 0.4, opacity: 0.9 },
] as const;

function tintBlobId(tone: string): string {
  return `tint-blob-${tone}`;
}

/** El celeste de base y las manchas encima, del tamaño que pida quien lo usa. */
function TintLayers({ width, height }: { width: number; height: number }) {
  return (
    <>
      <rect className="tint-fill-sky" width={width} height={height} />
      {TINT_BLOBS.map((blob) => (
        <rect key={blob.tone} width={width} height={height} fill={`url(#${tintBlobId(blob.tone)})`} />
      ))}
    </>
  );
}

export function IconTintDefs() {
  return (
    <svg className="svg-defs" aria-hidden focusable="false">
      <defs>
        {TINT_BLOBS.map((blob) => (
          <radialGradient key={blob.tone} id={tintBlobId(blob.tone)} cx={blob.cx} cy={blob.cy} r={blob.r}>
            <stop className={`tint-stop-${blob.tone}`} offset="0" stopOpacity={blob.opacity} />
            <stop className={`tint-stop-${blob.tone}`} offset="1" stopOpacity="0" />
          </radialGradient>
        ))}
        <pattern id={ICON_TINT_ID} width="1" height="1" patternContentUnits="objectBoundingBox">
          <TintLayers width={1} height={1} />
        </pattern>
        <pattern id={ART_TINT_ID} patternUnits="userSpaceOnUse" width="320" height="180">
          <TintLayers width={320} height={180} />
        </pattern>
      </defs>
    </svg>
  );
}
