// Los textos en español de la página de componentes. El catálogo trae los
// suyos en inglés y pensados para quien arma una app con Oli; estos son para
// quien escribe código con el SDK.
//
// `gen:components --check` falla si un componente o una propiedad del
// catálogo no tiene texto acá, o si acá queda un texto de algo que el
// catálogo ya no trae: así la página no se desfasa del SDK.

/** Los grupos de la página, en orden. La clave es la categoría del catálogo. */
export const GROUPS = [
  { key: 'layout', id: 'estructura', title: 'Estructura', intro: 'Ordenan el contenido de un lugar.' },
  { key: 'display', id: 'texto-y-cifras', title: 'Texto y cifras', intro: 'Muestran un texto, un número o una imagen.' },
  { key: 'feedback', id: 'estados', title: 'Estados y avisos', intro: 'Dicen qué pasa: un aviso, un vacío o una carga.' },
  { key: 'data', id: 'datos', title: 'Datos', intro: 'Pintan registros o cifras, con una consulta que corre Olibia o con datos propios.' },
  { key: 'crm', id: 'del-registro', title: 'Del registro', intro: 'Muestran el registro abierto. Solo van en una pestaña o en un widget.' },
  { key: 'action', id: 'acciones-y-enlaces', title: 'Acciones y enlaces', intro: 'Corren algo o llevan a otro lado.' }
];

/** Cómo se nombra cada lugar donde puede ir un componente. */
export const PLACEMENTS = { page: 'páginas', record_tab: 'pestañas de registro', record_widget: 'widgets' };

/** Los eventos, con lo que recibe cada uno. */
export const EVENTS = {
  onClick: '`onClick()`: al hacer clic. No recibe nada. Si devuelve una promesa, el botón muestra la carga hasta que termina.',
  onRowClick: '`onRowClick(row)`: al hacer clic en una fila. Recibe `{ id, values }`, con el `id` de la fila y solo las columnas declaradas.'
};

/** Cómo se muestra un valor: los formatos del catálogo. */
export const FORMATS = {
  auto: 'Olibia elige según el tipo del valor',
  raw: 'El valor tal cual',
  number: 'Un número con separador de miles',
  compact: 'Un número abreviado, como 1,2 M',
  currency: 'Un monto en la moneda del espacio',
  percent: 'Un porcentaje',
  date: 'Un día',
  datetime: 'Un día con su hora',
  relative: 'Hace cuánto, como «hace 3 días»'
};

/** Propiedades que se repiten con el mismo sentido. Un componente puede decir otra cosa en `props`. */
const SHARED = {
  tone: 'El color del estado. Siempre acompaña a un texto.',
  size: 'El tamaño.',
  gap: 'La separación entre los hijos, de la escala de espaciado.',
  emptyTitle: 'Lo que se lee cuando no hay filas.',
  query: 'Una consulta que corre Olibia, armada con `recordsQuery()`. Las filas no pasan por la app.',
  rows: 'Filas propias. Cada una lleva su `id`.'
};

/**
 * Un componente del catálogo:
 * - `purpose`: qué es, en una frase.
 * - `useWhen` y `avoid`: cuándo sí y cuándo no.
 * - `props`: qué es cada propiedad.
 * - `types`: el tipo del SDK cuando el del catálogo dice menos (`IconName` en vez de un texto).
 * - `sample`: el archivo de `samples/src/components/` con su muestra, o
 *   `sampleOf`: el componente en cuya muestra aparece.
 */
export const COMPONENTS = {
  Section: {
    purpose: 'Un bloque con título. Una pantalla es una columna de secciones.',
    useWhen: 'Úsalo para agrupar contenido relacionado bajo un título. Lo secundario va en una sección que se pliega.',
    avoid: 'No anides secciones. Un widget no las lleva: su marco ya tiene título.',
    props: {
      title: 'El título de la sección.',
      description: 'Una línea bajo el título.',
      count: 'Un número junto al título, como la cantidad de filas.',
      collapsible: 'Deja plegar la sección.',
      defaultCollapsed: 'La sección empieza plegada.'
    },
    sample: 'section'
  },
  Columns: {
    purpose: 'Dos o tres columnas, una al lado de la otra. En un ancho angosto se apilan.',
    useWhen: 'Úsalo para poner un bloque corto junto a otro, como una gráfica junto a sus cifras.',
    avoid: 'No pongas más de tres columnas ni una sola.',
    props: {},
    sample: 'columns'
  },
  Column: {
    purpose: 'Una columna de `Columns`.',
    useWhen: 'Va siempre como hijo de `Columns`.',
    props: {},
    sampleOf: 'Columns'
  },
  Tabs: {
    purpose: 'Pestañas dentro de una pantalla. Cada `Tab` lleva su contenido.',
    useWhen: 'Úsalo para dos a seis vistas del mismo tema que no hace falta ver a la vez.',
    avoid: 'No pongas pestañas dentro de pestañas ni pestañas en un widget.',
    props: {},
    sample: 'tabs'
  },
  Tab: {
    purpose: 'Una pestaña de `Tabs`.',
    useWhen: 'Va siempre como hijo de `Tabs`.',
    props: { label: 'El rótulo de la pestaña.' },
    sampleOf: 'Tabs'
  },
  Stack: {
    purpose: 'Apila sus hijos en una columna o en una fila.',
    useWhen: 'Úsalo para acomodar unos pocos bloques que una sección o unas columnas no cubren.',
    avoid: 'No rehagas con él la estructura de una página: para eso están `Section`, `Columns` y `Tabs`.',
    props: {
      direction: 'En columna o en fila.',
      align: 'Cómo se alinean los hijos en el eje contrario.',
      justify: 'Cómo se reparten los hijos a lo largo del eje.',
      wrap: 'En una fila, deja que los hijos pasen a la línea siguiente.'
    },
    sample: 'stack'
  },
  Grid: {
    purpose: 'Una rejilla de columnas iguales.',
    useWhen: 'Úsalo para varios bloques del mismo tipo, uno al lado del otro.',
    avoid: 'No pases de seis columnas. Una celda no ocupa más de una columna.',
    props: { columns: 'Cuántas columnas, o `auto` para que Olibia las reparta.' },
    sample: 'grid'
  },
  Divider: {
    purpose: 'Una línea fina entre dos bloques.',
    useWhen: 'Úsalo para separar dos grupos dentro de una misma sección.',
    props: {},
    sample: 'divider'
  },
  TextBlock: {
    purpose: 'Una línea o un párrafo de texto.',
    useWhen: 'Úsalo para una explicación corta cuando la variante sale de un dato. Con la variante fija, `Typography` se lee mejor.',
    avoid: 'No escribas párrafos largos ni repitas lo que ya dice el título de la sección.',
    props: { content: 'El texto.', variant: 'El estilo: título, subtítulo, cuerpo o nota.' },
    sample: 'text-block'
  },
  Stats: {
    purpose: 'De una a cuatro cifras clave en un mismo marco.',
    useWhen: 'Úsalo para totales, conteos y montos. El rótulo de cada cifra lleva su unidad o su período.',
    avoid: 'No pongas cifras de adorno.',
    props: { items: 'Las cifras. Cada una lleva su rótulo y su valor, y puede llevar un formato y una línea de contexto.' },
    sample: 'stats'
  },
  Badge: {
    purpose: 'Una etiqueta pequeña de estado.',
    useWhen: 'Úsalo para un estado o una categoría, como «En riesgo» o «Al día».',
    props: { label: 'El texto de la etiqueta.' },
    sample: 'badge'
  },
  Progress: {
    purpose: 'El avance hacia una meta.',
    useWhen: 'Úsalo solo cuando el valor es un avance de verdad: el porcentaje de una meta o los pasos cumplidos.',
    props: {
      label: 'Qué se está midiendo.',
      value: 'Cuánto se lleva.',
      max: 'El valor que completa el avance.',
      shape: 'Una barra o un círculo.'
    },
    sample: 'progress'
  },
  Avatar: {
    purpose: 'La imagen o las iniciales de una persona o de un registro.',
    useWhen: 'Úsalo junto a un nombre.',
    props: {
      name: 'El nombre. De ahí salen las iniciales.',
      src: 'Una imagen https de un host declarado en `permittedHosts.images`.'
    },
    sample: 'avatar'
  },
  Image: {
    purpose: 'Una imagen de un host permitido.',
    useWhen: 'Úsalo para una imagen que es contenido.',
    avoid: 'No uses imágenes como íconos ni de un host que no esté en `olibia.config.ts`.',
    props: {
      src: 'Una imagen https de un host declarado en `permittedHosts.images`.',
      alt: 'Lo que la imagen muestra, para quien no la ve.'
    },
    sample: 'image'
  },
  DescriptionList: {
    purpose: 'Una lista de pares de nombre y valor.',
    useWhen: 'Úsalo para unos pocos datos sobre una misma cosa.',
    avoid: 'No lo uses para las propiedades del registro: `RecordFields` ya las pinta, y editables.',
    props: {},
    sample: 'description-list'
  },
  'DescriptionList.Item': {
    purpose: 'Un par de la lista: un nombre y su valor.',
    useWhen: 'Va siempre como hijo de `DescriptionList`.',
    props: { label: 'El nombre del dato.', value: 'El valor como texto. Para otra cosa, usa los hijos.' },
    sampleOf: 'DescriptionList'
  },
  Banner: {
    purpose: 'Un mensaje que queda a la vista dentro de la pantalla.',
    useWhen: 'Úsalo para algo que la persona tiene que notar.',
    avoid: 'No lo uses para explicar la pantalla: para eso está el texto o la descripción de una sección.',
    props: { title: 'El título del mensaje.', message: 'El mensaje.' },
    sample: 'banner'
  },
  EmptyState: {
    purpose: 'Un mensaje de vacío.',
    useWhen: 'Úsalo pocas veces: las listas, las tablas y las gráficas ya pintan su propio vacío, su carga y su error.',
    props: { title: 'Qué es lo que falta.', description: 'Una línea que dice cómo empezar.' },
    sample: 'empty-state'
  },
  LoadingState: {
    purpose: 'Un estado de carga: un indicador o un esqueleto.',
    useWhen: 'Úsalo mientras la app espera sus propios datos. Lo que lleva una consulta ya pinta su carga.',
    props: { label: 'Lo que se está esperando.', variant: 'Un indicador que gira o un esqueleto del contenido.' },
    sample: 'loading-state'
  },
  Table: {
    purpose: 'Una tabla de registros. La primera columna identifica al registro.',
    useWhen: 'Úsalo para varios campos por registro, o para muchos registros. Con una consulta, se pagina sola.',
    avoid: 'No pases de seis columnas.',
    props: {
      columns:
        'Las columnas. Cada una nombra su campo. Sin rótulo, una columna de una consulta muestra el nombre que la propiedad tiene en el espacio.',
      frame: 'El marco de la tabla. Olibia lo elige: con borde si es corta y de lado a lado si es larga.'
    },
    sample: 'table'
  },
  List: {
    purpose: 'Una fila por registro, con título, subtítulo, un dato y una etiqueta.',
    useWhen: 'Úsalo para listas cortas, en widgets y en columnas angostas. Con muchos campos por fila conviene `Table`.',
    avoid: 'No pases de unas 20 filas en un widget.',
    props: {
      title: 'El título de cada fila. Se arma con `row()` o con `template()`.',
      subtitle: 'La segunda línea de cada fila.',
      meta: 'Un dato al final de cada fila.',
      badge: 'Una etiqueta por fila.',
      avatar: 'Muestra la imagen o las iniciales de cada registro.'
    },
    sample: 'list'
  },
  Chart: {
    purpose: 'Una gráfica de conteos o de sumas por grupo.',
    useWhen: 'Úsalo para una tendencia en el tiempo (línea o área) o para comparar categorías (barras, o torta de hasta seis porciones).',
    avoid: 'No grafiques lo que una tabla o una cifra explican mejor.',
    props: {
      kind: 'Barras, línea, área o torta.',
      title: 'El título de la gráfica.',
      height: 'El alto de la gráfica.',
      query: 'Un agregado que corre Olibia, armado con `aggregateQuery()`.',
      points: 'Puntos propios. Cada uno lleva su rótulo y su valor.'
    },
    sample: 'chart'
  },
  RecordFields: {
    purpose: 'Propiedades del registro abierto, con su nombre y su valor, editables en el lugar.',
    useWhen: 'Úsalo para mostrar o editar algunas propiedades del registro donde está la app.',
    avoid: 'No nombres propiedades que el objeto no tiene.',
    props: {
      fields: 'Las propiedades, por su nombre interno.',
      editable: 'Deja editar los valores en el lugar.',
      columns: 'En una o en dos columnas.'
    },
    sample: 'record-fields'
  },
  RelatedRecords: {
    purpose: 'Los registros relacionados con el abierto por una relación, en una tabla.',
    useWhen: 'Úsalo para la lista ya hecha de una relación, como los negocios de una empresa.',
    props: {
      relationKey: 'La relación, por su clave.',
      title: 'El título de la tabla.',
      columns: 'Las propiedades que se muestran, por su nombre interno.'
    },
    sample: 'related-records'
  },
  ActivityFeed: {
    purpose: 'La actividad del registro abierto: notas, correos, reuniones y cambios.',
    useWhen: 'Úsalo para dar contexto de lo que pasó con el registro.',
    props: { limit: 'Cuántos elementos trae.' },
    sample: 'activity-feed'
  },
  StageTracker: {
    purpose: 'La etapa del registro abierto en su pipeline, y su recorrido.',
    useWhen: 'Úsalo en registros que viven en un pipeline, como los negocios.',
    props: {},
    sample: 'stage-tracker'
  },
  OliBrief: {
    purpose: 'El resumen de Oli sobre el registro abierto: dónde está, qué pasó y qué falta.',
    useWhen: 'Úsalo al comienzo de una pestaña o de un widget.',
    props: {},
    sample: 'oli-brief'
  },
  Button: {
    purpose: 'Un botón que corre una acción al hacer clic.',
    useWhen: 'Úsalo para acciones. El primario va solo en el encabezado de una página o al pie de un diálogo, y uno por lugar.',
    avoid: 'No pongas varios botones primarios ni un botón que no hace nada.',
    props: {
      label: 'El texto del botón. Nombra su efecto.',
      icon: 'Un ícono, por su nombre.',
      emphasis: 'El peso del botón.',
      destructive: 'Marca una acción que borra o que no se deshace.'
    },
    types: { icon: 'IconName' },
    sample: 'button'
  },
  Link: {
    purpose: 'Un enlace hacia afuera de Olibia, a un host permitido.',
    useWhen: 'Úsalo para llevar a la persona a otro sitio. Para un destino dentro de Olibia está `OlibiaLink`.',
    avoid: 'No lo uses para correr una acción: eso es un `Button`.',
    props: {
      label: 'El texto del enlace.',
      href: 'Una URL https de un host declarado en `permittedHosts.links`.',
      to: 'Un destino dentro de Olibia. Es lo que usa `OlibiaLink`.'
    },
    types: { to: 'Destination' },
    sample: 'link'
  }
};

/** Los atajos: componentes del SDK que arman un nodo del catálogo con algo ya puesto. */
export const SHORTCUTS = {
  Typography: {
    group: 'display',
    exports: ['Typography.Title', 'Typography.Subtitle', 'Typography.Body', 'Typography.Caption'],
    purpose: 'Un texto con su variante en el nombre: `Typography.Title`, `Typography.Subtitle`, `Typography.Body` y `Typography.Caption`.',
    useWhen: 'Úsalo para todo texto suelto. Es un `TextBlock` con la variante ya elegida.',
    labels: {
      'Typography.Title': 'Un título',
      'Typography.Subtitle': 'Un subtítulo',
      'Typography.Body': 'Un párrafo',
      'Typography.Caption': 'Una nota, en letra más chica'
    },
    props: { content: 'El texto. También se puede pasar como texto hijo.' },
    sample: 'typography'
  },
  StatusBadge: {
    group: 'display',
    exports: ['StatusBadge'],
    purpose: 'Una etiqueta de estado que siempre dice su color.',
    useWhen: 'Úsalo cuando el color es parte del dato. Es un `Badge` con `tone` obligatorio.',
    sampleOf: 'Badge'
  },
  OlibiaLink: {
    group: 'action',
    exports: ['OlibiaLink'],
    purpose: 'Un enlace a un destino dentro de Olibia: un registro, una página de la app o sus ajustes.',
    useWhen: 'Úsalo para navegar sin recargar. Es un `Link` con `to` en vez de `href`. Lee más en [Navegación](/sdk/navigation).',
    sampleOf: 'Link'
  }
};

/** Los controles de `useForm`, con lo que captura cada uno. */
export const FORM_CONTROLS = {
  TextInput: 'Un texto de una línea',
  TextArea: 'Un texto largo',
  NumberInput: 'Un número',
  CurrencyInput: 'Un monto',
  PlainDateInput: 'Un día, sin hora',
  DateTimeInput: 'Un día con su hora',
  Combobox: 'Una opción de una lista que se despliega',
  RadioGroup: 'Una opción entre pocas, todas a la vista',
  Checkbox: 'Sí o no, como casilla',
  Toggle: 'Sí o no, como interruptor',
  UserCombobox: 'Una persona del espacio',
  RecordCombobox: 'Un registro',
  PropertyInput: 'El control de una propiedad del CRM, con sus opciones',
  SubmitButton: 'El botón que envía el formulario'
};

export const sharedProp = name => SHARED[name];
