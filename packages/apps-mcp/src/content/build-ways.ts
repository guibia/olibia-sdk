// ── Las cinco formas de construir sobre Olibia ──────────────────────────────
//
// Lo que devuelve `get_build_ways`. Dice lo mismo que la página «Formas de
// construir» de la documentación (`start-guide/ways-to-build`); una prueba
// revisa que cada página a la que apunta exista.
//
// El orden es el de preferencia: de la más simple a la que más trabajo pide.
// El agente recomienda la primera que cubre lo que la persona necesita.

export interface BuildWay {
  key: 'custom-action' | 'relation-table' | 'webview' | 'app-with-oli' | 'sdk-app';
  name: string;
  /** Si hay que escribir código. */
  code: boolean;
  what: string;
  /** Dónde aparece dentro de Olibia. */
  appears: string;
  useWhen: string;
  notFor: string;
  /** Quién la arma y dónde. */
  builtBy: string;
  /** La página de la documentación, para `fetch_doc`. */
  docPath: string;
}

export const BUILD_WAYS: readonly BuildWay[] = [
  {
    key: 'custom-action',
    name: 'Acción personalizada',
    code: false,
    what: 'Un botón de la ficha que abre un formulario corto y, al confirmar, hace algo sobre el registro: actualiza propiedades, llama a un endpoint de la empresa o las dos cosas. Deja historial de quién la ejecutó.',
    appears: 'En el Resumen de la ficha de un registro, dentro del widget Acciones.',
    useWhen: 'El equipo repite la misma edición sobre un registro, o hay que avisarle algo a otro sistema.',
    notFor: 'Mostrar información: una acción hace algo, no muestra una pantalla.',
    builtBy: 'Quien gestiona el objeto, en su Apariencia. Sin código.',
    docPath: 'no-code/custom-actions'
  },
  {
    key: 'relation-table',
    name: 'Tabla de relación',
    code: false,
    what: 'Una pestaña que lista los registros relacionados con el que está abierto, con buscador, filtros, orden y columnas resueltos en el servidor.',
    appears: 'En una pestaña de la ficha de un registro.',
    useWhen: 'Un registro tiene muchos relacionados y hay que trabajar sobre la lista.',
    notFor: 'Seleccionar filas o correr acciones en lote: es de solo lectura.',
    builtBy: 'Quien gestiona el objeto, en su Apariencia. Sin código.',
    docPath: 'no-code/relation-tables'
  },
  {
    key: 'webview',
    name: 'Webview',
    code: false,
    what: 'Una web del equipo dentro de Olibia. Olibia la muestra en un marco y le dice quién la está mirando.',
    appears: 'En la pantalla Apps o en una pestaña de la ficha.',
    useWhen: 'La pantalla ya existe como una web del equipo.',
    notFor: 'Una pantalla que todavía no existe. La web sigue siendo del equipo: la hospeda, la mantiene y decide qué hace.',
    builtBy: 'Quien gestiona el objeto o el espacio. Sin código dentro de Olibia.',
    docPath: 'no-code/webviews'
  },
  {
    key: 'app-with-oli',
    name: 'App con Oli',
    code: false,
    what: 'Una pantalla que Oli arma a partir de lo que la persona le pide, con los componentes de Olibia, datos reales y los permisos de quien la mira.',
    appears: 'En la pantalla Apps, en una pestaña de la ficha o en su Resumen.',
    useWhen: 'La pantalla no existe y no hace falta programarla.',
    notFor: 'Lógica propia: una app con Oli no lleva código. Para llamar a un sistema de la empresa usa una acción personalizada.',
    builtBy: 'Cualquier persona del espacio, conversando con Oli. Sin código.',
    docPath: 'no-code/apps-with-oli'
  },
  {
    key: 'sdk-app',
    name: 'App del SDK',
    code: true,
    what: 'Una app escrita en React y TypeScript con el paquete `olibia`. Es lo que este servidor ayuda a construir.',
    appears: 'En la pantalla Apps, en la ficha de un registro (pestañas y widgets), en sus acciones y en el buscador.',
    useWhen: 'La app necesita lógica propia que ninguna de las formas sin código cubre.',
    notFor: 'Lo que ya resuelve una forma sin código: es la que más trabajo pide de escribir y de mantener.',
    builtBy: 'Quien programa, con el comando `olibia` y este servidor.',
    docPath: 'sdk/first-app'
  }
];

/** Cómo elegir, en orden: la primera que alcanza es la respuesta. */
export const HOW_TO_CHOOSE: readonly string[] = [
  'Si alcanza con cambiar propiedades de un registro o avisarle a otro sistema, es una acción personalizada.',
  'Si lo que falta es ver y trabajar la lista de relacionados de un registro, es una tabla de relación.',
  'Si la pantalla ya existe fuera de Olibia, se conecta como webview.',
  'Si la pantalla no existe y no pide lógica propia, se le pide a Oli.',
  'Si ninguna alcanza, se escribe una app con el SDK.'
];

/** Lo que queda fuera de las cinco formas. */
export const ALSO: readonly string[] = [
  'La API de Olibia es para trabajar con los datos del espacio desde sistemas propios, fuera de la interfaz. Su página es `api/introduction`.',
  'Las formas se combinan: una app con Oli, por ejemplo, llama a un sistema de la empresa a través de una acción personalizada.'
];
