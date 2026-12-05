import type { AppContext, Destination, JsonValue, RecordRow, RecordValues } from '@olibia-internal/protocol';
import type { SettingsSchema, SettingsValues } from '../shared/settings';
import type {
  Avatar,
  Badge,
  Banner,
  Button,
  Chart,
  Column,
  Columns,
  DescriptionList,
  Divider,
  EmptyState,
  Grid,
  Image,
  Link,
  List,
  LoadingState,
  OlibiaLink,
  OliBrief,
  Progress,
  RecordFields,
  RelatedRecords,
  Section,
  Stack,
  StageTracker,
  Stats,
  StatusBadge,
  Tab,
  Table,
  Tabs,
  TextBlock,
  Typography,
  ActivityFeed
} from './components';
import type {
  ActionResult,
  AggregateData,
  AggregateInput,
  AggregateResult,
  AsyncCacheResult,
  AsyncLoader,
  BatchOptions,
  BatchSummary,
  RecordResult,
  RecordTarget,
  RecordsPage,
  RecordsQueryInput,
  RecordsResult
} from './data';
import type { FormApi } from './forms';
import type { FormSchema, FormValidator, FormValues, Forms } from './formSchema';
import type { Destinations, aggregateQuery, recordsQuery, row, template } from './helpers';
import type { FetchOptions, FetchResponse } from './server';
import type { SettingsFormApi } from './settings';
import type { AlertOptions, ConfirmOptions, ShowDialogOptions, ShowToastOptions } from './ui';

/** Lo que exporta `olibia/client`. El runtime lo pone en `__OLIBIA_SDK__.client`. */
export interface ClientApi {
  // ── Componentes: diseño ──
  Section: typeof Section;
  Columns: typeof Columns;
  Column: typeof Column;
  Tabs: typeof Tabs;
  Tab: typeof Tab;
  Stack: typeof Stack;
  Grid: typeof Grid;
  Divider: typeof Divider;

  // ── Componentes: texto y estado ──
  Typography: typeof Typography;
  TextBlock: typeof TextBlock;
  Badge: typeof Badge;
  StatusBadge: typeof StatusBadge;
  Banner: typeof Banner;
  Stats: typeof Stats;
  Progress: typeof Progress;
  EmptyState: typeof EmptyState;
  LoadingState: typeof LoadingState;
  Avatar: typeof Avatar;
  Image: typeof Image;
  DescriptionList: typeof DescriptionList;

  // ── Componentes: datos ──
  Table: typeof Table;
  List: typeof List;
  Chart: typeof Chart;

  // ── Componentes: bloques del CRM ──
  RecordFields: typeof RecordFields;
  RelatedRecords: typeof RelatedRecords;
  ActivityFeed: typeof ActivityFeed;
  StageTracker: typeof StageTracker;
  OliBrief: typeof OliBrief;

  // ── Componentes: acciones y enlaces ──
  Button: typeof Button;
  Link: typeof Link;
  OlibiaLink: typeof OlibiaLink;

  // ── Diálogos y avisos ──
  /** Abre un diálogo. La promesa se cumple cuando se cierra. */
  showDialog: (options: ShowDialogOptions) => Promise<void>;
  /** Un aviso breve que se va solo. */
  showToast: (options: ShowToastOptions) => Promise<void>;
  /** Un mensaje que la persona tiene que cerrar. */
  alert: (options: AlertOptions) => Promise<void>;
  /** Pide confirmación. Devuelve si la persona aceptó. */
  confirm: (options: ConfirmOptions) => Promise<boolean>;

  // ── Navegación ──
  Destinations: typeof Destinations;
  /** Lleva a la persona a un destino, sin recargar. */
  navigate: (to: Destination) => Promise<void>;

  // ── Formularios ──
  Forms: typeof Forms;
  /** Un formulario a partir de su esquema. */
  useForm: <S extends FormSchema>(
    schema: S,
    initialValues?: Partial<FormValues<S>>,
    validate?: FormValidator<S>
  ) => FormApi<S>;

  // ── Contexto ──
  /** Quién mira y dónde está montado este lugar: persona, espacio, registro, tema e idioma. */
  useAppContext: () => AppContext;

  // ── Datos: hooks ──
  /** El registro abierto, o el que se indique. Suspende mientras llega. */
  useRecord: (target?: Partial<RecordTarget>) => RecordResult;
  /** Registros de un objeto, con los filtros de las vistas. Suspende mientras llegan. */
  useRecords: (query: RecordsQueryInput) => RecordsResult;
  /** Un agregado: contar, sumar, promediar, mínimo o máximo. Suspende mientras llega. */
  useAggregate: (aggregate: AggregateInput) => AggregateResult;
  /** Guarda el resultado de funciones asíncronas por clave. Todas cargan a la vez. */
  useAsyncCache: <const L extends Readonly<Record<string, AsyncLoader>>>(loaders: L) => AsyncCacheResult<L>;

  // ── Datos: funciones ──
  getRecord: (target: RecordTarget) => Promise<RecordRow | null>;
  queryRecords: (query: RecordsQueryInput) => Promise<RecordsPage>;
  aggregateRecords: (aggregate: AggregateInput) => Promise<AggregateData>;
  /** Cambia propiedades de un registro, como quien mira. */
  updateRecord: (input: { object: string; id: string; values: RecordValues }) => Promise<RecordRow>;
  /** Crea un registro, como quien mira. */
  createRecord: (input: { object: string; values: RecordValues }) => Promise<RecordRow>;
  /** Corre una acción del catálogo de Olibia (`crm.note.create`, `custom.<id>`). */
  runAction: (key: string, input?: RecordValues, options?: { dryRun?: boolean }) => Promise<ActionResult>;
  /** Vuelve a leer todo: lo de los hooks y las consultas que corre Olibia. */
  refresh: () => Promise<void>;
  /** Procesa una selección de a tandas de hasta 250 registros, una tras otra. */
  runRecordBatches: (
    recordIds: readonly string[],
    run: (batch: string[], index: number) => void | Promise<void>,
    options?: BatchOptions
  ) => Promise<BatchSummary>;

  // ── Datos: consultas que corre Olibia ──
  recordsQuery: typeof recordsQuery;
  aggregateQuery: typeof aggregateQuery;
  row: typeof row;
  template: typeof template;

  // ── Ajustes ──
  Settings: {
    /** Los ajustes del espacio. Suspende la primera vez y se actualiza cuando cambian. */
    useSettings: <S extends SettingsSchema>(schema: S) => SettingsValues<S>;
    getSettings: <S extends SettingsSchema>(schema: S) => Promise<SettingsValues<S>>;
    setSettings: <S extends SettingsSchema>(schema: S, values: Partial<SettingsValues<S>>) => Promise<void>;
    /** Los controles de la página de ajustes: cada cambio se guarda solo. */
    useForm: <S extends SettingsSchema>(schema: S) => SettingsFormApi<S>;
  };

  // ── Servidor ──
  /** Un pedido firmado a un host declarado en `permittedHosts.fetch`. */
  fetch: (url: string, options?: FetchOptions) => Promise<FetchResponse>;
  /** Llama una función de servidor. Lo usa el código que genera el CLI. */
  callServerFunction: (fn: string, args?: readonly JsonValue[]) => Promise<JsonValue>;
}
