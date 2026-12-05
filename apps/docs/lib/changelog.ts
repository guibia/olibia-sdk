/**
 * El changelog de Olibia: lo nuevo, producto por producto.
 *
 * CONTENIDO DE EJEMPLO. Las cuatro entradas de abajo existen para ver el
 * diseño terminado; antes de publicar el sitio se cambian por las novedades
 * reales. Cada entrada es un dato: la página (`app/changelog`) y la franja de
 * «Ahora» (`app/now`) las pintan desde aquí.
 */

/** Los productos por los que se filtra. El color de cada uno vive en `globals.css` (`--product-*`). */
export const products = [
  { key: 'crm', title: 'CRM' },
  { key: 'analytics', title: 'Analytics' },
  { key: 'service', title: 'Servicio al cliente' },
  { key: 'developers', title: 'Developers' },
  { key: 'oli', title: 'Oli' },
] as const;

export type ProductKey = (typeof products)[number]['key'];

export function getProduct(key: ProductKey) {
  return products.find((product) => product.key === key)!;
}

/** La figura que acompaña a una entrada: un esquema dibujado con componentes. */
export type ChangelogFigure = 'oli-builder' | 'relation-table' | 'report-goal' | 'inbox';

export interface ChangelogHighlight {
  /** La idea, en negrita. */
  lead: string;
  text: string;
}

export interface ChangelogFix {
  kind: 'improvement' | 'fix';
  text: string;
}

export interface ChangelogEntry {
  /** La fecha en ISO (`2026-12-03`): es también el ancla de la entrada. */
  date: string;
  title: string;
  /** Una o dos líneas: salen en la línea de tiempo y en «Ahora». */
  summary: string;
  products: ProductKey[];
  figure: ChangelogFigure;
  /** Qué muestra la figura, para quien no la ve. */
  figureAlt: string;
  paragraphs: string[];
  highlights: ChangelogHighlight[];
  /** Mejoras y arreglos menores de la misma entrega. */
  fixes: ChangelogFix[];
  /** Dónde leer más, dentro del sitio. */
  link?: { label: string; href: string };
}

/** De la más nueva a la más vieja. */
export const changelog: ChangelogEntry[] = [
  {
    date: '2026-12-03',
    title: 'Construye sobre Olibia',
    summary: 'Cinco formas de extender Olibia, de un botón en la ficha a una app con código, y Oli para armar pantallas con una frase.',
    products: ['developers', 'oli'],
    figure: 'oli-builder',
    figureAlt:
      'El constructor de apps: a la izquierda una app de cobranza con tres cifras y una tabla de facturas; a la derecha, el panel de Oli con el pedido.',
    paragraphs: [
      'Olibia ya se puede extender. Tu equipo decide cuánto quiere construir: desde un botón que llama a un sistema propio hasta una app completa en React y TypeScript.',
      'Lo que construyes aparece donde la gente trabaja: en la ficha de un registro, en el menú de apps, en las acciones masivas y en el buscador.',
    ],
    highlights: [
      {
        lead: 'Apps con Oli.',
        text: 'Describe la pantalla que necesitas y Oli la arma con los componentes de Olibia. Después la ajustas con un clic.',
      },
      {
        lead: 'El SDK.',
        text: 'El paquete olibia trae los componentes, los formularios y el acceso a los datos, siempre con los permisos de quien mira.',
      },
      {
        lead: 'El contrato de la API.',
        text: 'Todas las operaciones de la versión 1, con sus parámetros, sus respuestas y los alcances que exige cada una.',
      },
      {
        lead: 'Dos servidores MCP.',
        text: 'Uno le enseña el SDK a tu agente de programación; el otro conecta un asistente con tu CRM.',
      },
    ],
    fixes: [
      { kind: 'improvement', text: 'Developers, en Configuración, reúne las llaves de la API, las apps y el MCP.' },
      { kind: 'improvement', text: 'Cada página de la documentación se puede copiar como Markdown para un agente.' },
    ],
    link: { label: 'Formas de construir', href: '/start-guide/ways-to-build' },
  },
  {
    date: '2026-11-19',
    title: 'Tablas de relación en la ficha',
    summary: 'Lo relacionado con un registro, como una tabla en su ficha: con buscador, filtros, orden y las columnas que elijas.',
    products: ['crm'],
    figure: 'relation-table',
    figureAlt:
      'La ficha de una empresa con la pestaña Fronteras abierta: una tabla con buscador, filtros, orden y columnas.',
    paragraphs: [
      'Una empresa tiene contactos, negocios y fronteras. Hasta ahora había que ir a otro listado para verlos todos. Desde hoy, cada relación puede ser una pestaña de la ficha.',
    ],
    highlights: [
      {
        lead: 'Una tabla de verdad.',
        text: 'Busca, filtra y ordena sin salir de la ficha. El orden y los filtros corren en el servidor, así que sirven igual con diez registros o con diez mil.',
      },
      {
        lead: 'Tus columnas.',
        text: 'Elige qué propiedades se ven y en qué orden. Cada persona conserva su vista.',
      },
      {
        lead: 'Sin código.',
        text: 'Quien administra el espacio la configura desde Apariencia, en un minuto.',
      },
    ],
    fixes: [
      { kind: 'improvement', text: 'El total de registros relacionados se ve en el nombre de la pestaña.' },
      { kind: 'fix', text: 'El buscador de la ficha ya no pierde el texto al cambiar de pestaña.' },
      { kind: 'fix', text: 'Las columnas de fecha respetan el formato del espacio.' },
    ],
    link: { label: 'Tablas de relación', href: '/no-code/relation-tables' },
  },
  {
    date: '2026-11-04',
    title: 'Metas en tus reportes',
    summary: 'Ponle una meta a cualquier métrica y mira, en la misma gráfica, qué tan cerca está el equipo de cumplirla.',
    products: ['analytics'],
    figure: 'report-goal',
    figureAlt:
      'Una gráfica de barras por semana con una línea punteada que marca la meta, y una cifra que dice 86 % de la meta.',
    paragraphs: [
      'Un número solo no dice si la semana fue buena. Con una meta al lado, sí. Ahora cada métrica de Analytics puede tener la suya.',
    ],
    highlights: [
      {
        lead: 'La meta, en la gráfica.',
        text: 'Una línea marca el objetivo del periodo. De un vistazo se ve qué semanas lo pasaron y cuáles se quedaron cortas.',
      },
      {
        lead: 'Por equipo o por persona.',
        text: 'Define una meta para todos o repártela. El avance se calcula solo.',
      },
      {
        lead: 'Avisos a tiempo.',
        text: 'Si a mitad de periodo el ritmo no alcanza, quien es responsable de la meta recibe un aviso.',
      },
    ],
    fixes: [
      { kind: 'improvement', text: 'Los reportes cargan más rápido al cambiar el rango de fechas.' },
      { kind: 'fix', text: 'Las etiquetas de valor ya no se enciman en barras muy angostas.' },
    ],
  },
  {
    date: '2026-10-21',
    title: 'Una sola bandeja para cada conversación',
    summary: 'Correo, llamadas y WhatsApp de un mismo cliente, juntos y en orden, con el registro del CRM al lado.',
    products: ['service', 'crm'],
    figure: 'inbox',
    figureAlt:
      'Una bandeja con tres conversaciones a la izquierda, cada una con el ícono de su canal, y a la derecha un hilo de mensajes.',
    paragraphs: [
      'Un cliente escribe por correo, llama y sigue por WhatsApp. Para tu equipo es una sola conversación, y ahora Olibia la muestra así.',
    ],
    highlights: [
      {
        lead: 'Todos los canales, un hilo.',
        text: 'Cada mensaje dice por dónde llegó. Respondes por el mismo canal sin cambiar de pantalla.',
      },
      {
        lead: 'El contexto, al lado.',
        text: 'La ficha del contacto, sus negocios y su actividad se ven junto a la conversación.',
      },
      {
        lead: 'Nada se queda sin dueño.',
        text: 'Cada conversación tiene una persona responsable y un estado, para que el equipo sepa qué falta por responder.',
      },
    ],
    fixes: [
      { kind: 'improvement', text: 'La bandeja recuerda el filtro con el que la dejaste.' },
      { kind: 'fix', text: 'El contador de conversaciones abiertas se actualiza al responder.' },
    ],
  },
];

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Una fecha ISO sin zona horaria, como fecha en UTC: no cambia según dónde se compile. */
export function parseDate(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

/** «3 dic 2026». */
export function formatDate(iso: string): string {
  const date = parseDate(iso);
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

/** El nombre corto de un mes, por su índice. */
export function monthName(index: number): string {
  return MONTHS[index]!;
}
