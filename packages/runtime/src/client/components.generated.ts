// ─────────────────────────────────────────────────────────────────────────────
// ARCHIVO GENERADO. NO LO EDITES A MANO.
//
// Lo escribe `packages/sdk/scripts/generate-components.mjs` a partir de
// `catalog/native-app-manifest.json` (el catálogo de las apps nativas de
// olibia-web) y `catalog/sdk-primitives.json` (lo que agrega el SDK).
// Para regenerarlo: `corepack pnpm --filter olibia generate`.
// ─────────────────────────────────────────────────────────────────────────────

import type { ReactNode } from 'react';
import type {
  Destination,
  HostQuery,
  JsonValue,
  LiteralPoint,
  LiteralRow,
  NodeEventName,
  NodeEventPayloads
} from '@olibia-internal/protocol';

// ── Valores ─────────────────────────────────────────────────────────────────

/** Cómo se muestra un valor. */
export type ValueFormat = 'auto' | 'raw' | 'number' | 'compact' | 'currency' | 'percent' | 'date' | 'datetime' | 'relative';

/** Una ruta que resuelve Olibia al pintar, como `row.name` en una lista. Se arma con `row(...)`. */
export interface ValueRef {
  $ref: string;
  format?: ValueFormat;
  fallback?: string;
}

/** Un texto con huecos que resuelve Olibia, como `{{row.name}}`. Se arma con `template(...)`. */
export interface ValueTemplate {
  $tpl: string;
}

/** Un texto: literal, una ruta o un texto con huecos. */
export type TextValue = string | ValueRef | ValueTemplate;

/** Un valor: literal, una ruta, un texto con huecos, una lista o un objeto de valores. */
export type DynamicValue = string | number | boolean | null | ValueRef | ValueTemplate | DynamicValue[] | { [key: string]: DynamicValue };

/** Los íconos del design system que una app puede nombrar. */
export type IconName =
  | 'grid'
  | 'rocket'
  | 'star'
  | 'heart'
  | 'flag'
  | 'trophy'
  | 'lightbulb'
  | 'flash'
  | 'fire'
  | 'sparkling'
  | 'check'
  | 'time'
  | 'calendar'
  | 'pin'
  | 'global'
  | 'settings'
  | 'compass'
  | 'home'
  | 'bookmark'
  | 'bell'
  | 'notification'
  | 'search'
  | 'eye'
  | 'key'
  | 'medal'
  | 'crown'
  | 'magic'
  | 'dashboard'
  | 'apps'
  | 'bolt'
  | 'line'
  | 'bar'
  | 'bar2'
  | 'barGrouped'
  | 'barH'
  | 'pie'
  | 'donut'
  | 'area'
  | 'bubble'
  | 'pulse'
  | 'stock'
  | 'funds'
  | 'stack'
  | 'focus'
  | 'filter'
  | 'exchange'
  | 'database'
  | 'table'
  | 'orgchart'
  | 'hashtag'
  | 'percent'
  | 'calculator'
  | 'trendUp'
  | 'trendDown'
  | 'pie2'
  | 'chartBox'
  | 'numbers'
  | 'briefcase'
  | 'calendarCheck'
  | 'calendarEvent'
  | 'mail'
  | 'send'
  | 'inbox'
  | 'archive'
  | 'attachment'
  | 'clipboard'
  | 'task'
  | 'todo'
  | 'listCheck'
  | 'edit'
  | 'pencil'
  | 'draft'
  | 'fileText'
  | 'fileList'
  | 'fileChart'
  | 'fileCopy'
  | 'folder'
  | 'folderOpen'
  | 'book'
  | 'sticky'
  | 'printer'
  | 'presentation'
  | 'timer'
  | 'hourglass'
  | 'alarm'
  | 'phone'
  | 'chat'
  | 'discuss'
  | 'qa'
  | 'video'
  | 'mic'
  | 'link'
  | 'plug'
  | 'tools'
  | 'hammer'
  | 'bug'
  | 'terminal'
  | 'code'
  | 'braces'
  | 'pushpin'
  | 'mailSend'
  | 'calendar2'
  | 'filePdf'
  | 'survey'
  | 'newspaper'
  | 'megaphone'
  | 'bookOpen'
  | 'building'
  | 'building2'
  | 'store'
  | 'bank'
  | 'government'
  | 'hotel'
  | 'community'
  | 'money'
  | 'card'
  | 'cash'
  | 'coins'
  | 'coin'
  | 'wallet'
  | 'safe'
  | 'bill'
  | 'refund'
  | 'exchangeDollar'
  | 'coupon'
  | 'cart'
  | 'bag'
  | 'gift'
  | 'truck'
  | 'plane'
  | 'car'
  | 'charging'
  | 'gas'
  | 'scales'
  | 'auction'
  | 'award'
  | 'handCoin'
  | 'securePayment'
  | 'priceTag'
  | 'diamond'
  | 'user'
  | 'team'
  | 'group'
  | 'userAdd'
  | 'userStar'
  | 'userHeart'
  | 'userSettings'
  | 'userSearch'
  | 'userVoice'
  | 'account'
  | 'service'
  | 'emotion'
  | 'happy'
  | 'mental'
  | 'thumb'
  | 'thumbDown'
  | 'walk'
  | 'run'
  | 'cloud'
  | 'camera'
  | 'image'
  | 'tv'
  | 'smartphone'
  | 'computer'
  | 'laptop'
  | 'server'
  | 'hardDrive'
  | 'wifi'
  | 'signal'
  | 'battery'
  | 'lock'
  | 'unlock'
  | 'umbrella'
  | 'roadmap'
  | 'navigation'
  | 'rocket2'
  | 'planet'
  | 'flask'
  | 'testTube'
  | 'microscope'
  | 'capsule'
  | 'firstAid'
  | 'leaf'
  | 'plant'
  | 'seedling'
  | 'sun'
  | 'moon'
  | 'rainbow'
  | 'drop'
  | 'water'
  | 'earth'
  | 'tree'
  | 'flower'
  | 'bear'
  | 'bug2'
  | 'rainy'
  | 'snowy'
  | 'windy'
  | 'thunderstorms'
  | 'haze'
  | 'tempHot'
  | 'music'
  | 'headphone'
  | 'gamepad'
  | 'cup'
  | 'restaurant'
  | 'cake'
  | 'apple'
  | 'bread'
  | 'beer'
  | 'goblet'
  | 'football'
  | 'basketball'
  | 'boxing'
  | 'bike'
  | 'riding'
  | 'shield'
  | 'shieldCheck'
  | 'shieldStar'
  | 'checkDouble'
  | 'closeCircle'
  | 'addCircle'
  | 'question'
  | 'information'
  | 'alert'
  | 'errorWarning'
  | 'forbid'
  | 'refresh'
  | 'repeat'
  | 'history'
  | 'swap'
  | 'download'
  | 'upload'
  | 'share'
  | 'external'
  | 'command'
  | 'at'
  | 'verified';

/** Los colores de un ícono de app. */
export type IconColor =
  | 'slate'
  | 'gray'
  | 'error'
  | 'warning'
  | 'away'
  | 'success'
  | 'stable'
  | 'verified'
  | 'feature'
  | 'highlighted';

/** Los operadores de filtro: el vocabulario de las vistas de Olibia. */
export type FilterOperator =
  | 'contains'
  | 'does_not_contain'
  | 'starts_with'
  | 'ends_with'
  | 'is'
  | 'is_not'
  | 'in'
  | 'not_in'
  | 'includes'
  | 'includes_none'
  | 'greater_than'
  | 'less_than'
  | 'before'
  | 'after'
  | 'older_than_days'
  | 'within_last_days'
  | 'between'
  | 'empty'
  | 'not_empty'
  | 'has_connection'
  | 'has_no_connection';

// ── Datos, eventos e hijos ──────────────────────────────────────────────────

/** Una consulta de registros que corre Olibia. Se arma con `recordsQuery(...)`. */
export type RecordsQuery = Extract<HostQuery, { $query: 'records' }>;

/** Un agregado que corre Olibia. Se arma con `aggregateQuery(...)`. */
export type AggregateQuery = Extract<HostQuery, { $query: 'aggregate' }>;

/** Texto como hijo de un componente: pasa a la propiedad que el catálogo espera. */
export type TextChildren = string | number | readonly (string | number | null | undefined | false)[];

/** La función de un evento. Si devuelve una promesa, el control muestra la carga hasta que termina. */
export type NodeEventHandler<E extends NodeEventName> = NodeEventPayloads[E] extends undefined
  ? () => void | Promise<void>
  : (event: NodeEventPayloads[E]) => void | Promise<void>;

// ── Componentes ─────────────────────────────────────────────────────────────

/**
 * `Section` (nodo `section`). A titled block of a screen; screens are a column of sections (no cards).
 *
 * Cuándo usarlo: Group related content under a heading. Put secondary content in a collapsible one.
 * Evitar: Nesting sections. In widgets: the widget frame already has a title.
 * Lugares: page, record_tab.
 */
export interface SectionProps {
  title?: TextValue;
  description?: TextValue;
  count?: DynamicValue;
  collapsible?: boolean;
  defaultCollapsed?: boolean;
  /** Los hijos. Acepta: columns, text, stats, badge, progress, alert, list, table, chart, emptyState, recordFields, relatedRecords, activityFeed, stageTracker, oliBrief, form, button. */
  children?: ReactNode;
  /**
   * Ranura `actions`. Acepta: button.
   * Máximo 3.
   */
  actions?: ReactNode;
}

/**
 * `Columns` (nodo `columns`). Two or three columns side by side; they stack on narrow widths.
 *
 * Cuándo usarlo: Place a short block next to another (a chart next to its stats).
 * Evitar: More than 3 columns, or one column alone.
 * Lugares: page, record_tab, record_widget.
 */
export interface ColumnsProps {
  /**
   * Los hijos. Acepta: column.
   * Máximo 3.
   */
  children?: ReactNode;
}

/**
 * `Column` (nodo `column`). One column inside `columns`.
 *
 * Cuándo usarlo: Always as a child of `columns`.
 * Lugares: page, record_tab, record_widget.
 */
export interface ColumnProps {
  /** Los hijos. Acepta: text, stats, badge, progress, alert, list, table, chart, emptyState, recordFields, relatedRecords, activityFeed, stageTracker, oliBrief, form, button. */
  children?: ReactNode;
}

/**
 * `Tabs` (nodo `tabs`). Tabs inside a screen; each `tab` holds its own content.
 *
 * Cuándo usarlo: Two to six views of the same subject that are not needed at once.
 * Evitar: Tabs inside tabs; tabs in widgets.
 * Lugares: page, record_tab.
 */
export interface TabsProps {
  /**
   * Los hijos. Acepta: tab.
   * Máximo 6.
   */
  children?: ReactNode;
}

/**
 * `Tab` (nodo `tab`). One tab inside `tabs`.
 *
 * Cuándo usarlo: Always as a child of `tabs`.
 * Lugares: page, record_tab.
 */
export interface TabProps {
  /** Entre 1 y 40 caracteres. */
  label: string;
  /** Los hijos. Acepta: section, columns, text, stats, badge, progress, alert, list, table, chart, emptyState, recordFields, relatedRecords, activityFeed, stageTracker, oliBrief, form, button. */
  children?: ReactNode;
}

/**
 * `TextBlock` (nodo `text`). A line or paragraph of text, styled by the design system tokens.
 *
 * Cuándo usarlo: Short explanations. Use $tpl to mix data: "Saldo de {{record.name}}".
 * Evitar: Long paragraphs; repeating what a section title already says.
 * Lugares: page, record_tab, record_widget.
 */
export interface TextProps {
  /** También se puede pasar como texto hijo. */
  content?: TextValue;
  /** Por defecto: `"body"`. */
  variant?: 'title' | 'subtitle' | 'body' | 'note';
  /** Texto hijo: pasa a `content`. */
  children?: TextChildren;
}

/** Un elemento de `items` en `Stats`. */
export interface StatsItem {
  label: TextValue;
  value: DynamicValue;
  format?: ValueFormat;
  hint?: TextValue;
}

/**
 * `Stats` (nodo `stats`). One to four key figures (KPIs) in a single frame.
 *
 * Cuándo usarlo: Totals, counts and amounts. Values come from record fields or query aggregations (`queries.<id>.agg.<field>`, `queries.<id>.total`).
 * Evitar: Decorative numbers; computing values (ask for an aggregation instead).
 * Lugares: page, record_tab, record_widget.
 */
export interface StatsProps {
  /** Entre 1 y 4 elementos. */
  items: StatsItem[];
}

/**
 * `Badge` (nodo `badge`). A small status label.
 *
 * Cuándo usarlo: A state or category ("En riesgo", "Al día"). Pair with visibleWhen for states.
 * Lugares: page, record_tab, record_widget.
 */
export interface BadgeProps {
  /** También se puede pasar como texto hijo. */
  label?: TextValue;
  /** Por defecto: `"neutral"`. */
  tone?: 'neutral' | 'info' | 'success' | 'warning' | 'error';
  /** Texto hijo: pasa a `label`. */
  children?: TextChildren;
}

/**
 * `Progress` (nodo `progress`). Progress toward a target.
 *
 * Cuándo usarlo: Only when the value is real progress (percent of a goal, steps done).
 * Lugares: page, record_tab, record_widget.
 */
export interface ProgressProps {
  label?: TextValue;
  value: DynamicValue;
  /**
   * Mayor que 0.
   * Por defecto: `100`.
   */
  max?: number;
  /** Por defecto: `"bar"`. */
  shape?: 'bar' | 'circle';
}

/**
 * `Banner` (nodo `alert`). A persistent inline message.
 *
 * Cuándo usarlo: Something the person must notice; usually with visibleWhen.
 * Evitar: Explaining the screen; use text or a section description.
 * Lugares: page, record_tab, record_widget.
 */
export interface AlertProps {
  title?: TextValue;
  /** También se puede pasar como texto hijo. */
  message?: TextValue;
  /** Por defecto: `"info"`. */
  tone?: 'info' | 'success' | 'warning' | 'error';
  /** Texto hijo: pasa a `message`. */
  children?: TextChildren;
}

/**
 * `List` (nodo `list`). One row per record: title, subtitle, meta and a badge, from `row.*`.
 *
 * Cuándo usarlo: Short lists (widgets, side columns). Prefer `table` for many fields.
 * Evitar: More than ~20 rows in a widget; inventing fields not in the query.
 * Lugares: page, record_tab, record_widget.
 */
export interface ListProps {
  title: TextValue;
  subtitle?: TextValue;
  meta?: TextValue;
  badge?: TextValue;
  /** Por defecto: `true`. */
  avatar?: boolean;
  emptyTitle?: string;
  /** Una consulta que corre Olibia, armada con `recordsQuery(...)`. Las filas no pasan por la app. */
  query?: RecordsQuery;
  /** Filas que pone la app. Cada una lleva su `id`. Hasta 500. */
  rows?: LiteralRow[];
  /** Evento `onRowClick`. */
  onRowClick?: NodeEventHandler<'onRowClick'>;
}

/** Un elemento de `columns` en `Table`. */
export interface TableColumn {
  /** Mínimo 1 carácter. */
  field: string;
  label?: string;
  format?: ValueFormat;
}

/**
 * `Table` (nodo `table`). A records table (first column is the record identity). Paging is automatic: with more rows than the query `limit`, the footer shows the range and the pages. The engine picks the frame: bordered for a short table, edge to edge for a long one; set `frame` only if the person asks.
 *
 * Cuándo usarlo: Several fields per record, or many records.
 * Evitar: Columns that are not fields of the query object; more than 8 columns in a tab.
 * Lugares: page, record_tab, record_widget.
 */
export interface TableProps {
  /** Entre 1 y 12 elementos. */
  columns: TableColumn[];
  emptyTitle?: string;
  frame?: 'auto' | 'bordered' | 'full';
  /** Una consulta que corre Olibia, armada con `recordsQuery(...)`. Las filas no pasan por la app. */
  query?: RecordsQuery;
  /** Filas que pone la app. Cada una lleva su `id`. Hasta 500. */
  rows?: LiteralRow[];
  /** Evento `onRowClick`. */
  onRowClick?: NodeEventHandler<'onRowClick'>;
}

/**
 * `Chart` (nodo `chart`). A chart of a `crm.series` query (grouped counts or sums).
 *
 * Cuándo usarlo: Trends over time (line, area) or a comparison by category (bar, pie ≤6 slices).
 * Evitar: Charts that a table or a stat explains better.
 * Lugares: page, record_tab, record_widget.
 */
export interface ChartProps {
  kind: 'bar' | 'line' | 'area' | 'pie';
  title?: TextValue;
  /** Por defecto: `"medium"`. */
  height?: 'small' | 'medium' | 'large';
  /** Un agregado que corre Olibia, armado con `aggregateQuery(...)`. */
  query?: AggregateQuery;
  /** Puntos que pone la app. Hasta 500. */
  points?: LiteralPoint[];
}

/**
 * `EmptyState` (nodo `emptyState`). An explicit empty message.
 *
 * Cuándo usarlo: Rarely: lists, tables and charts already show their own empty, loading and error states.
 * Lugares: page, record_tab, record_widget.
 */
export interface EmptyStateProps {
  title: TextValue;
  description?: TextValue;
}

/**
 * `RecordFields` (nodo `recordFields`). Properties of the open record, label and value, editable in place.
 *
 * Cuándo usarlo: Show or edit some fields of the record the app lives in.
 * Evitar: Fields that do not exist on the object.
 * Lugares: record_tab, record_widget.
 */
export interface RecordFieldsProps {
  /** Entre 1 y 30 elementos. */
  fields: string[];
  /** Por defecto: `true`. */
  editable?: boolean;
  /** Por defecto: `1`. */
  columns?: 1 | 2;
}

/**
 * `RelatedRecords` (nodo `relatedRecords`). The records related to the open one through a relation, as a table.
 *
 * Cuándo usarlo: A ready-made list of a relation (fronteras of a company, deals of a contact).
 * Lugares: record_tab, record_widget.
 */
export interface RelatedRecordsProps {
  /** Mínimo 1 carácter. */
  relationKey: string;
  title?: TextValue;
  /** Máximo 8 elementos. */
  columns?: string[];
}

/**
 * `ActivityFeed` (nodo `activityFeed`). The activity of the open record (notes, emails, meetings, changes).
 *
 * Cuándo usarlo: Context of what happened with the record.
 * Lugares: record_tab, record_widget.
 */
export interface ActivityFeedProps {
  /**
   * Entre 1 y 50.
   * Por defecto: `10`.
   */
  limit?: number;
}

/**
 * `StageTracker` (nodo `stageTracker`). The pipeline stage of the open record and its journey.
 *
 * Cuándo usarlo: Records that live in a pipeline (deals, leads).
 * Lugares: record_tab, record_widget.
 */
export interface StageTrackerProps {
  // Sin propiedades.
}

/**
 * `OliBrief` (nodo `oliBrief`). Oli's summary of the open record: where it is, what happened, what's missing.
 *
 * Cuándo usarlo: A quick briefing at the top of a record tab or widget.
 * Lugares: record_tab, record_widget.
 */
export interface OliBriefProps {
  // Sin propiedades.
}

/**
 * `Form` (nodo `form`). A form with its submit button (the primary action). Values are `form.<key>`.
 *
 * Cuándo usarlo: Collect data and then update or create a record, or run a custom action, in onSubmit.
 * Evitar: A separate submit button; forms without onSubmit.
 * Lugares: page, record_tab, record_widget.
 */
export interface FormProps {
  title?: TextValue;
  /** Entre 1 y 40 caracteres. */
  submitLabel?: string;
  /** Sin botón de envío: cada campo avisa con `onChange` y la app guarda. */
  autosave?: boolean;
  /** Evento `onSubmit`. */
  onSubmit?: NodeEventHandler<'onSubmit'>;
  /** Los hijos. Acepta: field, text, alert. */
  children?: ReactNode;
}

/**
 * `Field` (nodo `field`). One field of a form: a record property (`property`) or a free input (`input`).
 *
 * Cuándo usarlo: Inside `form`. Use `property` to edit record data; `input` for data to send.
 * Evitar: Fields outside a form; both `property` and `input`.
 * Lugares: page, record_tab, record_widget.
 */
export interface FieldProps {
  /**
   * Patrón: `^[a-z][a-z0-9_]*$`.
   * En el árbol viaja como `key`.
   */
  name: string;
  label: TextValue;
  /** Mínimo 1 carácter. */
  property?: string;
  input?: 'text' | 'long_text' | 'number' | 'currency' | 'date' | 'datetime' | 'select' | 'radio' | 'checkbox' | 'switch' | 'user' | 'record';
  /** Por defecto: `false`. */
  required?: boolean;
  /** Máximo 50 elementos. */
  options?: (string | { value: string; label: string })[];
  defaultValue?: DynamicValue;
  /** Solo con `input: "text"`: el teclado y la validación del control. */
  format?: 'email' | 'tel' | 'url';
  /** Mínimo de un número, o de una fecha en ISO 8601. */
  min?: number | string;
  /** Máximo de un número, o de una fecha en ISO 8601. */
  max?: number | string;
  /**
   * Solo con `input: "record"`: el objeto cuyos registros se eligen.
   * Mínimo 1 carácter.
   */
  object?: string;
  /** El mensaje de validación que se pinta debajo del campo. */
  error?: string;
  /** Un valor que la app pone desde el código. Cuando `rev` cambia, Olibia reemplaza el valor del campo por `value`. */
  assign?: { rev: number; value: JsonValue };
  /** Evento `onChange`. */
  onChange?: NodeEventHandler<'onChange'>;
}

/**
 * `Button` (nodo `button`). A button that runs steps on click.
 *
 * Cuándo usarlo: Actions. `primary` only in the page header or a modal footer, and one per surface. Endpoints only through `runAction`.
 * Evitar: Several primary buttons; buttons that do nothing.
 * Lugares: page, record_tab, record_widget.
 */
export interface ButtonProps {
  /** También se puede pasar como texto hijo. */
  label?: TextValue;
  /** Un ícono del design system, por su nombre. */
  icon?: IconName;
  /** Por defecto: `"secondary"`. */
  emphasis?: 'primary' | 'secondary' | 'tertiary';
  destructive?: boolean;
  /** Evento `onClick`. */
  onClick?: NodeEventHandler<'onClick'>;
  /** Texto hijo: pasa a `label`. */
  children?: TextChildren;
}

/**
 * `Stack` (nodo `stack`). Stacks its children in a column or a row, with a gap from the spacing scale.
 *
 * Cuándo usarlo: Arranging a few blocks that a section or columns do not cover.
 * Evitar: Rebuilding a page layout that `Section`, `Columns` or `Tabs` already give.
 * Lugares: page, record_tab, record_widget.
 */
export interface StackProps {
  /** Por defecto: `"column"`. */
  direction?: 'column' | 'row';
  /** Por defecto: `"medium"`. */
  gap?: 'none' | 'xsmall' | 'small' | 'medium' | 'large' | 'xlarge';
  align?: 'start' | 'center' | 'end' | 'stretch' | 'baseline';
  justify?: 'start' | 'center' | 'end' | 'between';
  wrap?: boolean;
  /** Los hijos. Acepta: cualquier componente. */
  children?: ReactNode;
}

/**
 * `Grid` (nodo `grid`). A grid of equal columns.
 *
 * Cuándo usarlo: Several blocks of the same kind side by side.
 * Evitar: More than 6 columns; cells that span several columns.
 * Lugares: page, record_tab, record_widget.
 */
export interface GridProps {
  /** Por defecto: `"auto"`. */
  columns?: number | 'auto';
  /** Por defecto: `"medium"`. */
  gap?: 'none' | 'xsmall' | 'small' | 'medium' | 'large' | 'xlarge';
  /** Los hijos. Acepta: cualquier componente. */
  children?: ReactNode;
}

/**
 * `Divider` (nodo `divider`). A thin line between two blocks.
 *
 * Cuándo usarlo: Separating two groups inside the same section.
 * Lugares: page, record_tab, record_widget.
 */
export interface DividerProps {
  // Sin propiedades.
}

/**
 * `Avatar` (nodo `avatar`). The picture or the initials of a person or a record.
 *
 * Cuándo usarlo: Next to a name.
 * Lugares: page, record_tab, record_widget.
 */
export interface AvatarProps {
  /**
   * De acá salen las iniciales.
   * Mínimo 1 carácter.
   */
  name: string;
  /** Una imagen https de un host declarado en `permittedHosts.images`. */
  src?: string;
  /** Por defecto: `"medium"`. */
  size?: 'small' | 'medium' | 'large';
}

/**
 * `Image` (nodo `image`). An image from a permitted host.
 *
 * Cuándo usarlo: A picture that is content, not decoration.
 * Evitar: Images as icons; hosts that are not declared in `olibia.config.ts`.
 * Lugares: page, record_tab, record_widget.
 */
export interface ImageProps {
  /**
   * Una imagen https de un host declarado en `permittedHosts.images`.
   * Mínimo 1 carácter.
   */
  src: string;
  /** Lo que la imagen muestra, para quien no la ve. */
  alt: string;
  /** Por defecto: `"medium"`. */
  size?: 'small' | 'medium' | 'large' | 'full';
}

/**
 * `Link` (nodo `link`). A link: to a permitted host (`href`) or to a place inside Olibia (`to`).
 *
 * Cuándo usarlo: Taking the person somewhere else.
 * Evitar: A link that runs an action: that is a `Button`.
 * Lugares: page, record_tab, record_widget.
 */
export interface LinkProps {
  /**
   * Mínimo 1 carácter.
   * También se puede pasar como texto hijo.
   */
  label?: string;
  /** Una URL https de un host declarado en `permittedHosts.links`. */
  href?: string;
  /** Un destino dentro de Olibia, armado con `Destinations`. */
  to?: Destination;
  /** Texto hijo: pasa a `label`. */
  children?: TextChildren;
}

/**
 * `DescriptionList` (nodo `descriptionList`). A list of label and value pairs.
 *
 * Cuándo usarlo: A handful of facts about one thing.
 * Evitar: Record properties: `RecordFields` already paints them, editable.
 * Lugares: page, record_tab, record_widget.
 */
export interface DescriptionListProps {
  /** Los hijos. Acepta: descriptionItem. */
  children?: ReactNode;
}

/**
 * `DescriptionList.Item` (nodo `descriptionItem`). One pair of a description list: a label and its value.
 *
 * Cuándo usarlo: Inside `DescriptionList`.
 * Lugares: page, record_tab, record_widget.
 */
export interface DescriptionItemProps {
  /** Mínimo 1 carácter. */
  label: string;
  /**
   * El valor como texto. Para otra cosa, usa los hijos.
   * También se puede pasar como texto hijo.
   */
  value?: string;
  /** Los hijos. Acepta: text, badge, link, avatar. */
  children?: ReactNode;
}

/**
 * `LoadingState` (nodo `loading`). A loading state: a spinner or a skeleton.
 *
 * Cuándo usarlo: While the app waits for its own data. Blocks with a query already paint theirs.
 * Lugares: page, record_tab, record_widget.
 */
export interface LoadingProps {
  label?: string;
  /** Por defecto: `"spinner"`. */
  variant?: 'spinner' | 'skeleton';
}

/** Las propiedades de cada tipo de nodo. */
export interface NodePropsByType {
  section: SectionProps;
  columns: ColumnsProps;
  column: ColumnProps;
  tabs: TabsProps;
  tab: TabProps;
  text: TextProps;
  stats: StatsProps;
  badge: BadgeProps;
  progress: ProgressProps;
  alert: AlertProps;
  list: ListProps;
  table: TableProps;
  chart: ChartProps;
  emptyState: EmptyStateProps;
  recordFields: RecordFieldsProps;
  relatedRecords: RelatedRecordsProps;
  activityFeed: ActivityFeedProps;
  stageTracker: StageTrackerProps;
  oliBrief: OliBriefProps;
  form: FormProps;
  field: FieldProps;
  button: ButtonProps;
  stack: StackProps;
  grid: GridProps;
  divider: DividerProps;
  avatar: AvatarProps;
  image: ImageProps;
  link: LinkProps;
  descriptionList: DescriptionListProps;
  descriptionItem: DescriptionItemProps;
  loading: LoadingProps;
}
