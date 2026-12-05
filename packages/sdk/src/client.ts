// `olibia/client`: los componentes, los hooks y las funciones que usa el
// código de una app dentro de Olibia.
//
// Acá no hay implementación: dentro de Olibia, el runtime trae la suya y este
// módulo ni siquiera se carga (las importaciones apuntan a su global). Fuera
// de Olibia, cada exportación busca ese mismo global al usarse, así el código
// de la app compila, se puede simular en una prueba y funciona de verdad con
// `olibia/testing`.

import type { ClientApi } from '@olibia-internal/runtime';
import { UnavailableError } from '@olibia-internal/runtime/shared';

export type * from '@olibia-internal/runtime/client-types';
export type { PageSlug, RecordTabId, SettingsSchema, SettingsValues } from '@olibia-internal/runtime/shared';

// Lo que no necesita a Olibia para funcionar: arma valores y nada más.
export { Destinations, Forms, aggregateQuery, recordsQuery, row, template } from '@olibia-internal/runtime/pure';

type Loose = (...args: unknown[]) => unknown;

const client = (): ClientApi => {
  const sdk = (globalThis as { __OLIBIA_SDK__?: { client: ClientApi } }).__OLIBIA_SDK__;
  if (!sdk) {
    throw new UnavailableError(
      '`olibia/client` solo funciona dentro de Olibia. En una prueba, arranca la app con `olibia/testing`.'
    );
  }
  return sdk.client;
};

/** Una exportación que se resuelve en el runtime cada vez que se usa. */
const proxy = <K extends keyof ClientApi>(name: K): ClientApi[K] =>
  ((...args: unknown[]) => (client()[name] as Loose)(...args)) as unknown as ClientApi[K];

/** Lo mismo, para lo que cuelga de otra exportación (`Typography.Title`). */
const member = <K extends keyof ClientApi, M extends keyof ClientApi[K]>(group: K, name: M): ClientApi[K][M] =>
  ((...args: unknown[]) => (client()[group][name] as Loose)(...args)) as unknown as ClientApi[K][M];

// ── Componentes: diseño ──

/** Un bloque con título. Las pantallas son una columna de secciones. */
export const Section = proxy('Section');
/** Dos o tres columnas lado a lado; en angosto se apilan. */
export const Columns = proxy('Columns');
/** Una columna de `Columns`. */
export const Column = proxy('Column');
/** Pestañas dentro de una pantalla. */
export const Tabs = proxy('Tabs');
/** Una pestaña de `Tabs`. */
export const Tab = proxy('Tab');
/** Apila a sus hijos en columna o en fila, con un espacio del sistema. */
export const Stack = proxy('Stack');
/** Una grilla de columnas iguales. */
export const Grid = proxy('Grid');
/** Una línea entre dos bloques. */
export const Divider = proxy('Divider');

// ── Componentes: texto y estado ──

/** Texto con jerarquía: `Title`, `Subtitle`, `Body` y `Caption`. */
export const Typography: ClientApi['Typography'] = {
  Title: member('Typography', 'Title'),
  Subtitle: member('Typography', 'Subtitle'),
  Body: member('Typography', 'Body'),
  Caption: member('Typography', 'Caption')
};
/** Un párrafo de texto. */
export const TextBlock = proxy('TextBlock');
/** Una etiqueta chica. */
export const Badge = proxy('Badge');
/** Un estado, con su tono y su texto. */
export const StatusBadge = proxy('StatusBadge');
/** Un mensaje fijo dentro de la pantalla. */
export const Banner = proxy('Banner');
/** De una a cuatro cifras clave. */
export const Stats = proxy('Stats');
/** El avance hacia una meta, en barra o en círculo. */
export const Progress = proxy('Progress');
/** Un vacío explícito. Los bloques con datos ya traen el suyo. */
export const EmptyState = proxy('EmptyState');
/** La carga, mientras la app espera sus propios datos. */
export const LoadingState = proxy('LoadingState');
/** La foto o las iniciales de una persona o un registro. */
export const Avatar = proxy('Avatar');
/** Una imagen de un host declarado. */
export const Image = proxy('Image');
/** Una lista de pares: rótulo y valor. Cada par es un `DescriptionList.Item`. */
export const DescriptionList: ClientApi['DescriptionList'] = Object.assign(proxy('DescriptionList'), {
  Item: member('DescriptionList', 'Item')
});

// ── Componentes: datos ──

/** Una tabla de registros: con una consulta que corre Olibia o con filas propias. */
export const Table = proxy('Table');
/** Una fila por registro: título, subtítulo, dato e insignia. */
export const List = proxy('List');
/** Una gráfica de barras, línea, área o torta. */
export const Chart = proxy('Chart');

// ── Componentes: bloques del CRM ──

/** Propiedades del registro abierto, editables en el lugar. */
export const RecordFields = proxy('RecordFields');
/** Los registros relacionados con el abierto, por una relación. */
export const RelatedRecords = proxy('RelatedRecords');
/** La actividad del registro abierto. */
export const ActivityFeed = proxy('ActivityFeed');
/** La etapa del registro abierto y su recorrido. */
export const StageTracker = proxy('StageTracker');
/** El resumen de Oli del registro abierto. */
export const OliBrief = proxy('OliBrief');

// ── Componentes: acciones y enlaces ──

/** Un botón. Si su función devuelve una promesa, muestra la carga hasta que termina. */
export const Button = proxy('Button');
/** Un enlace hacia afuera, solo a los hosts que la app declara. */
export const Link = proxy('Link');
/** Un enlace a un lugar de Olibia, armado con `Destinations`. */
export const OlibiaLink = proxy('OlibiaLink');

// ── Diálogos y avisos ──

/** Abre un diálogo. La promesa se cumple cuando se cierra. */
export const showDialog = proxy('showDialog');
/** Un aviso breve que se va solo. */
export const showToast = proxy('showToast');
/** Un mensaje que la persona tiene que cerrar. */
export const alert = proxy('alert');
/** Pide confirmación. Devuelve si la persona aceptó. */
export const confirm = proxy('confirm');

// ── Navegación ──

/** Lleva a la persona a un destino, sin recargar. */
export const navigate = proxy('navigate');

// ── Formularios ──

/** Un formulario a partir de su esquema: devuelve el `Form`, el `SubmitButton` y los controles. */
export const useForm: ClientApi['useForm'] = (schema, initialValues, validate) =>
  client().useForm(schema, initialValues, validate);

// ── Contexto ──

/** Quién mira y dónde está montado este lugar. */
export const useAppContext = proxy('useAppContext');

// ── Datos ──

/** El registro abierto, o el que se indique. Suspende mientras llega. */
export const useRecord = proxy('useRecord');
/** Registros de un objeto, con los filtros de las vistas. Suspende mientras llegan. */
export const useRecords = proxy('useRecords');
/** Un agregado: contar, sumar, promediar, mínimo o máximo. Suspende mientras llega. */
export const useAggregate = proxy('useAggregate');
/** Guarda el resultado de funciones asíncronas por clave. Todas cargan a la vez. */
export const useAsyncCache: ClientApi['useAsyncCache'] = loaders => client().useAsyncCache(loaders);
/** Lee un registro. */
export const getRecord = proxy('getRecord');
/** Busca registros. */
export const queryRecords = proxy('queryRecords');
/** Calcula un agregado. */
export const aggregateRecords = proxy('aggregateRecords');
/** Cambia propiedades de un registro, como quien mira. */
export const updateRecord = proxy('updateRecord');
/** Crea un registro, como quien mira. */
export const createRecord = proxy('createRecord');
/** Corre una acción del catálogo de Olibia. */
export const runAction = proxy('runAction');
/** Vuelve a leer todo: lo de los hooks y las consultas que corre Olibia. */
export const refresh = proxy('refresh');
/** Procesa una selección de a tandas de hasta 250 registros. */
export const runRecordBatches = proxy('runRecordBatches');

// ── Ajustes ──

/** Los ajustes de la app en este espacio: leerlos, guardarlos y armar su página. */
export const Settings: ClientApi['Settings'] = {
  useSettings: schema => client().Settings.useSettings(schema),
  getSettings: schema => client().Settings.getSettings(schema),
  setSettings: (schema, values) => client().Settings.setSettings(schema, values),
  useForm: schema => client().Settings.useForm(schema)
};

// ── Servidor ──

/** Un pedido firmado a un host declarado en `permittedHosts.fetch`. */
export const fetch = proxy('fetch');
/** Llama una función de servidor. Lo usa el código que genera el CLI. */
export const callServerFunction = proxy('callServerFunction');
