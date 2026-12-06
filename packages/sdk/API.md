# API del paquete `olibia`

Lo que exporta el paquete, exportación por exportación, con su firma y una
línea que dice qué hace. Es la referencia para quien construye el CLI, el
sitio de documentación y el MCP Olibia: Creador de Apps. Describe el código
tal como está, no un plan.

- **Versión:** 0.1.0. Runtime 1.0.0 (mayor 1), protocolo 1, React 19.3.1.
- **Catálogo:** los 22 componentes de las apps nativas más 9 primitivas del
  SDK. El detalle de cada propiedad está en
  [`components.json`](./components.json), que se genera y viaja en el paquete.
- **Lo que todavía no responde** está marcado así: `sin backend`. La lista
  completa está en [Lo que responde «todavía no»](#lo-que-responde-todavía-no).

## Índice

1. [Las entradas del paquete](#las-entradas-del-paquete)
2. [`olibia`](#olibia)
3. [`olibia/client`](#olibiaclient)
4. [`olibia/server`](#olibiaserver)
5. [`olibia/testing`](#olibiatesting)
6. [Lo que responde «todavía no»](#lo-que-responde-todavía-no)
7. [Contrato con el CLI](#contrato-con-el-cli)
8. [Contrato con el anfitrión](#contrato-con-el-anfitrión)
9. [Lo que no entra en esta versión](#lo-que-no-entra-en-esta-versión)

## Las entradas del paquete

| Import | Para qué | Dónde corre |
| --- | --- | --- |
| `olibia` | Declarar extensiones, páginas, ajustes y la configuración; los errores | En todos lados |
| `olibia/client` | Componentes, hooks, diálogos, formularios, datos y navegación | Dentro de Olibia (en el Worker de la app) y en pruebas |
| `olibia/server` | Lo que usa un `*.server.ts`, un webhook o un evento | En el servidor (`sin backend`; en `olibia dev`, en la máquina de quien programa) |
| `olibia/testing` | Pintar una app a un árbol y simular a Olibia | En pruebas (Node) |
| `olibia/globals` | Solo tipos: los globales que existen dentro de Olibia | En el `tsconfig.json` de la app |
| `olibia/components.json` | El catálogo de componentes, como datos | CLI, MCP Olibia: Creador de Apps, sitio |
| `olibia/package.json` | La versión del paquete | CLI |

El binario es `olibia` (`bin/olibia.js`). Ver [Contrato con el CLI](#contrato-con-el-cli).

Dependencias de quien instala: `react` (19.3 o superior) y, para tipos,
`@types/react`. `typescript` es opcional: el CLI lo usa para revisar tipos.
`react-reconciler`, `scheduler`, `esbuild` y `fflate` vienen con el paquete:
los dos primeros los usa `olibia/testing` y los otros dos, el CLI.

Dentro de Olibia la app no carga ni `react` ni este paquete: sus
importaciones de `react`, `react/jsx-runtime`, `olibia` y `olibia/client`
apuntan al global que pone el runtime. Por eso `olibia/client` no tiene
implementación propia: cada exportación busca ese global al usarse. Fuera de
Olibia y sin `olibia/testing`, usar una exportación de `olibia/client` lanza
`UnavailableError`, salvo las que solo arman valores (`Forms`,
`Destinations`, `recordsQuery`, `aggregateQuery`, `row`, `template`), que
funcionan siempre.

## `olibia`

### Extensiones y páginas

```ts
Extensions.defineExtension<T extends ExtensionDefinition>(definition: T): T
Extensions.definePage<T extends PageDefinition>(definition: T): T
```

- `Extensions.defineExtension`: declara una extensión. Va como exportación
  por defecto de `src/app/extensions/<carpeta>/extension.tsx`. Revisa `type`,
  `id` (kebab-case, hasta 64 caracteres), `label` (hasta 60) y que traiga su
  `onTrigger`, `Tab` o `Widget`; si algo falta lanza `OlibiaError` con código
  `invalid`.
- `Extensions.definePage`: declara una página. Va como exportación por
  defecto de `src/app/pages/<slug>/page.tsx`. El slug es el nombre de la
  carpeta, no una propiedad.

Los seis tipos de extensión (`ExtensionDefinition` es la unión):

| `type` | Campos propios | Qué recibe |
| --- | --- | --- |
| `record-action` | `objects?`, `group?`, `onTrigger` | `{ recordId, object, context }` |
| `bulk-record-action` | `objects?`, `onTrigger` | `{ recordIds, object, context }` |
| `record-widget` | `objects?`, `Widget` | El componente recibe `{ recordId, object }` |
| `record-tab` | `objects?`, `Tab` | El componente recibe `{ recordId, object }` |
| `object-action` | `objects?`, `onTrigger` | `{ object, context }` |
| `command` | `onTrigger` | `{ context }` |

Todos llevan `id: string`, `label: string` e `icon?: IconName`. `objects` es
un slug o una lista de slugs (`'company'` o `['company', 'deal']`); sin
`objects` la extensión aparece en todos los objetos. Un `command` no lleva
`objects`: ponerlo falla al compilar. `group` es el grupo bajo el que sale
una `record-action` en las acciones de la ficha (un texto de 1 a 40
caracteres); las acciones con el mismo grupo salen juntas y, sin `group`, la
acción va sin grupo. Solo lo lleva una `record-action`: en otro tipo falla al
compilar. `onTrigger` puede
devolver una promesa: la acción termina cuando la promesa se cumple.

```ts
interface PageDefinition {
  name: string;
  icon?: IconName;
  variant?: 'full' | 'centered';
  Page: ComponentType;
}
```

Tipos exportados: `ExtensionDefinition`, `ActionExtension`,
`RecordActionExtension`, `BulkRecordActionExtension`,
`RecordWidgetExtension`, `RecordTabExtension`, `ObjectActionExtension`,
`CommandExtension`, `RecordActionTrigger`, `BulkRecordActionTrigger`,
`ObjectActionTrigger`, `CommandTrigger`, `RecordSurfaceProps`,
`PageDefinition`, `ExtensionType`, `AppContext`, `IconName`, `IconColor`.

### Ajustes (declaración)

```ts
Settings.string(): SettingField<string>
Settings.number(): SettingField<number>
Settings.boolean(): SettingField<boolean>
Settings.defineWorkspaceSchema<S>(fields: S): SettingsSchema<S>
Settings.defineWorkspacePage<S extends SettingsSchema>(schema: S, Page: ComponentType): SettingsPageDefinition<S>
```

- `Settings.defineWorkspaceSchema`: declara los ajustes de la app. Va como
  exportación por defecto de `src/app/settings/schema.ts`. Los nombres van en
  minúsculas, con números y guion bajo.
- `Settings.defineWorkspacePage`: declara la página de ajustes. Va como
  exportación por defecto de `src/app/settings/page.tsx`.
- `SettingsValues<S>`: los valores de un esquema. Lo que nadie definió vale
  `null`.

Tipos exportados: `SettingField`, `SettingKind`, `SettingValue`,
`SettingsShape`, `SettingsSchema`, `SettingsValues`, `SettingsPageDefinition`.

### Configuración

```ts
defineConfig<T extends OlibiaConfig>(config: T): T
```

Declara la configuración de la app. Va como exportación por defecto de
`olibia.config.ts`. Devuelve lo mismo que recibe: la validación completa la
hace el CLI contra el esquema del manifiesto.

```ts
interface OlibiaConfig {
  slug: string;
  name: string;
  description?: string;
  icon?: { name: IconName; color?: IconColor };
  scopes?: readonly Scope[];                       // `${string}:${string}`
  permittedHosts?: { fetch?: readonly string[]; images?: readonly string[]; links?: readonly string[] };
  connections?: readonly ConnectionConfig[];       // { key, label, kind: 'secret' | 'oauth2', scope: 'workspace' | 'user' }
  appToken?: boolean;                              // la app usa la API sin una persona, desde su servidor
}
```

La versión de la app no va acá: sale del `package.json` del proyecto.

**Una app sin interfaz.** Una app no está obligada a tener páginas ni
extensiones. Con `appToken: true` y al menos un alcance en `scopes`, la app
usa la API desde su propio servidor, con las credenciales de la app, y no
aparece en ningún lugar de Olibia. `olibia build` genera su paquete solo con
el manifiesto, sin código del cliente, y se sube igual que cualquier otra.
Quien administra acepta, al instalarla, que la app lea y escriba sin que una
persona la esté usando. Una app con lugares también puede declarar
`appToken`.

### Errores

```ts
class OlibiaError extends Error { readonly code: ErrorCode }
class UnavailableError extends OlibiaError                  // code: 'unavailable'
class ServerFunctionsUnavailableError extends OlibiaError   // code: 'server_functions_unavailable'
isOlibiaError(value: unknown): value is OlibiaError
```

- `OlibiaError`: el error de todo pedido a Olibia. `code` es uno de:
  `invalid`, `forbidden`, `scope_missing`, `host_not_permitted`, `not_found`,
  `timeout`, `cancelled`, `rate_limited`, `unavailable`,
  `server_functions_unavailable`, `internal`.
- `isOlibiaError`: reconoce un error del SDK aunque haya dos copias cargadas
  (la del runtime y la del paquete). Es más seguro que `instanceof`.

### Tipos del proyecto

```ts
interface Register {}
type PageSlug     // 'resumen' | ... si el proyecto tiene `.olibia/register.d.ts`; si no, string
type RecordTabId  // los ids de las pestañas de la app, más cualquier texto
```

`Register` se completa por aumento de módulo. Lo escribe el CLI en
`.olibia/register.d.ts`:

```ts
import 'olibia';

declare module 'olibia' {
  interface Register {
    pageSlug: 'resumen' | 'detalle';
    recordTabId: 'cobranza';
  }
}
```

Con eso, `Destinations.appPage('otra')` falla al compilar.

### Para el CLI

```ts
registerApp(app: AppRegistration): void
SDK_VERSION: string
SDK_INFO: { version: string; runtime: 1; protocol: 1; catalog: string }
```

- `registerApp`: registra las extensiones, las páginas y los ajustes. Lo
  llama una sola vez la entrada que genera el CLI. Fuera de Olibia lanza
  `UnavailableError`.
- `SDK_INFO`: el bloque `sdk` del manifiesto de una app. `catalog` es la
  huella del catálogo de componentes de esta versión del SDK (la misma que
  trae `components.json` en `catalog.sha256`).

```ts
interface AppRegistration {
  extensions?: readonly ExtensionDefinition[];
  pages?: Readonly<Record<string, PageDefinition>>;   // por slug
  settings?: { schema?: SettingsSchema; page?: SettingsPageDefinition } | null;
  catalog?: string;                                   // la huella con la que se compiló
}
```

## `olibia/client`

### Componentes

Cada componente describe un nodo: no pinta nada. Olibia lo dibuja con el
design system. No hay clases, colores ni tamaños.

| Componente | Nodo | Propiedades (`?` opcional) | Eventos | Hijos |
| --- | --- | --- | --- | --- |
| `Section` | `section` | `title?`, `description?`, `count?`, `collapsible?`, `defaultCollapsed?` | - | nodos; ranura `actions` (hasta 3 botones) |
| `Columns` | `columns` | - | - | hasta 3 `Column` |
| `Column` | `column` | - | - | nodos |
| `Tabs` | `tabs` | - | - | hasta 6 `Tab` |
| `Tab` | `tab` | `label` | - | nodos |
| `Stack` | `stack` | `direction?`, `gap?`, `align?`, `justify?`, `wrap?` | - | nodos |
| `Grid` | `grid` | `columns?` (1 a 6 o `'auto'`), `gap?` | - | nodos |
| `Divider` | `divider` | - | - | - |
| `Typography.Title` | `text` (`variant: 'title'`) | `content?` | - | texto |
| `Typography.Subtitle` | `text` (`variant: 'subtitle'`) | `content?` | - | texto |
| `Typography.Body` | `text` (`variant: 'body'`) | `content?` | - | texto |
| `Typography.Caption` | `text` (`variant: 'note'`) | `content?` | - | texto |
| `TextBlock` | `text` | `content?`, `variant?` | - | texto |
| `Badge` | `badge` | `label?`, `tone?` | - | texto |
| `StatusBadge` | `badge` | `label?`, `tone` | - | texto |
| `Banner` | `alert` | `title?`, `message?`, `tone?` | - | texto |
| `Stats` | `stats` | `items` (1 a 4: `label`, `value`, `format?`, `hint?`) | - | - |
| `Progress` | `progress` | `label?`, `value`, `max?`, `shape?` (`'bar'` o `'circle'`) | - | - |
| `EmptyState` | `emptyState` | `title`, `description?` | - | - |
| `LoadingState` | `loading` | `label?`, `variant?` (`'spinner'` o `'skeleton'`) | - | - |
| `Avatar` | `avatar` | `name`, `src?`, `size?` | - | - |
| `Image` | `image` | `src`, `alt`, `size?` | - | - |
| `DescriptionList` | `descriptionList` | - | - | `DescriptionList.Item` |
| `DescriptionList.Item` | `descriptionItem` | `label`, `value?` | - | texto o nodos |
| `Table` | `table` | `columns` (1 a 12: `field`, `label?`, `format?`), `emptyTitle?`, `frame?`, `query?`, `rows?` | `onRowClick` | - |
| `List` | `list` | `title`, `subtitle?`, `meta?`, `badge?`, `avatar?`, `emptyTitle?`, `query?`, `rows?` | `onRowClick` | - |
| `Chart` | `chart` | `kind` (`'bar'`, `'line'`, `'area'`, `'pie'`), `title?`, `height?`, `query?`, `points?` | - | - |
| `RecordFields` | `recordFields` | `fields`, `editable?`, `columns?` (1 o 2) | - | - |
| `RelatedRecords` | `relatedRecords` | `relationKey`, `title?`, `columns?` | - | - |
| `ActivityFeed` | `activityFeed` | `limit?` | - | - |
| `StageTracker` | `stageTracker` | - | - | - |
| `OliBrief` | `oliBrief` | - | - | - |
| `Button` | `button` | `label?`, `icon?`, `emphasis?`, `destructive?` | `onClick` | texto |
| `Link` | `link` | `href`, `label?` | - | texto |
| `OlibiaLink` | `link` | `to` (un `Destination`), `label?` | - | texto |

Reglas que valen para todos:

- **Texto hijo.** Donde la columna Hijos dice «texto», el texto hijo pasa a
  la propiedad correspondiente (`content`, `label`, `message`, `value`):
  `<Button>Guardar</Button>` es lo mismo que `<Button label="Guardar" />`.
- **Eventos.** Son funciones. Si devuelven una promesa, el control muestra la
  carga hasta que termina. `onClick()` no recibe nada; `onRowClick(row)`
  recibe `{ id, values }` con el `id` de la fila y solo las columnas
  declaradas.
- **Datos de `Table`, `List` y `Chart`.** O una consulta que corre Olibia
  (`query`, armada con `recordsQuery` o `aggregateQuery`: las filas no pasan
  por la app) o datos propios (`rows` con un `id` por fila, hasta 500;
  `points` con `label` y `value`).
- **Textos de `List`.** `title`, `subtitle`, `meta` y `badge` se resuelven
  por fila: se arman con `row('campo')` o `template('{{row.campo}}')`.
- **`RecordFields`, `RelatedRecords`, `ActivityFeed`, `StageTracker` y
  `OliBrief`** solo tienen sentido dentro de un registro (pestaña o widget).
- **Las primitivas del SDK** (`Stack`, `Grid`, `Divider`, `Avatar`, `Image`,
  `Link`, `DescriptionList` y `LoadingState`) son hijos válidos de cualquier
  contenedor: `Section`, `Column`, `Tab`, `Stack`, `Grid`, la raíz de un
  lugar y un diálogo. Los componentes del catálogo sí dicen dónde caben: la
  lista de cada uno está en `components.json`.
- **`null` y `undefined`** en una propiedad significan «sin valor»: la
  propiedad no viaja.

Tipos exportados: las propiedades de cada nodo (`SectionProps`, `TableProps`,
`TableColumn`, `StatsItem`, `ButtonProps`, `AlertProps`, `TextProps` y el
resto, una por nodo), `TypographyProps`, `StatusBadgeProps`, `LinkProps`,
`OlibiaLinkProps`, `NodeComponent`, `TextValue`, `ValueRef`, `ValueTemplate`,
`ValueFormat`, `DynamicValue`, `IconName`, `IconColor`, `FilterOperator`,
`RecordsQuery`, `AggregateQuery`, `LiteralRow`, `LiteralPoint`,
`NodeEventHandler`, `TextChildren`.

### Diálogos y avisos

```ts
showDialog(options: { title: string; Dialog: ComponentType<DialogProps>; size?: 'small' | 'medium' | 'large' }): Promise<void>
showToast(options: { title: string; text?: string; variant?: 'neutral' | 'success' | 'warning' | 'error' }): Promise<void>
alert(options: { title: string; text?: string; okLabel?: string }): Promise<void>
confirm(options: { title: string; text?: string; confirmLabel?: string; cancelLabel?: string; confirmVariant?: 'primary' | 'destructive' }): Promise<boolean>
```

- `showDialog`: abre un diálogo. La promesa se cumple cuando se cierra. El
  componente recibe `{ hideDialog }` (`DialogProps`). Los diálogos se apilan,
  con un tope de 4.
- `showToast`: un aviso breve que se va solo.
- `alert`: un mensaje que la persona tiene que cerrar.
- `confirm`: pide confirmación y devuelve si la persona aceptó. Si el lugar
  que la abrió se cierra, devuelve `false`.

El diálogo queda atado al lugar o a la acción que lo abrió: si ese lugar se
cierra, Olibia lo cierra.

### Navegación

```ts
Destinations.record(target: { object: string; recordId: string }, options?: { tab?: RecordTabId }): Destination
Destinations.appPage(slug: PageSlug): Destination
Destinations.appSettings(): Destination
navigate(to: Destination): Promise<void>
```

- `Destinations`: arma un destino. No navega.
- `navigate`: lleva a la persona a un destino, sin recargar. Si el destino
  no existe no hace nada y deja un aviso en la consola.
- `OlibiaLink` (componente): un enlace a un destino. `Link` va hacia afuera,
  solo a los hosts de `permittedHosts.links`.

### Formularios

```ts
Forms.string(): StringField        // .optional() .default(v) .multiline() .url() .email() .tel()
Forms.number(): NumberField        // .optional() .default(v) .min(n) .max(n)
Forms.currency(): CurrencyField    // .optional() .default(v) .min(n) .max(n)
Forms.boolean(): BooleanField      // .default(v)
Forms.dateTime(): DateTimeField    // .optional() .default(v) .min(v) .max(v); ISO 8601
Forms.plainDate(): PlainDateField  // .optional() .default(v) .min(v) .max(v); AAAA-MM-DD
Forms.record(): RecordField        // .optional() .object(slug); el valor es el id del registro
Forms.user(): UserField            // .optional(); el valor es el id de la persona
Forms.property(slug: string): PropertyField  // .optional(); atado a una propiedad del CRM

useForm<S extends FormSchema>(
  schema: S,
  initialValues?: Partial<FormValues<S>>,
  validate?: (values: FormValues<S>) => FormErrors<S> | void | Promise<FormErrors<S> | void>
): FormApi<S>
```

`useForm` devuelve:

| Miembro | Qué es |
| --- | --- |
| `Form` | El formulario. Propiedades: `onSubmit(values)`, `title?`. Exactamente uno |
| `SubmitButton` | El botón de envío: `label` o texto hijo. Uno, hijo directo de `Form` |
| `TextInput` | Texto. `type?`: `'text'`, `'email'`, `'tel'`, `'url'` |
| `TextArea` | Texto largo |
| `NumberInput` | Número |
| `CurrencyInput` | Monto |
| `Checkbox`, `Toggle` | Sí o no |
| `DateTimeInput`, `PlainDateInput` | Fecha con hora, y día sin hora |
| `Combobox`, `RadioGroup` | Una opción entre varias. `options`: textos o `{ value, label }` |
| `UserCombobox` | Una persona del espacio |
| `RecordCombobox` | Un registro. `object?` si el campo no lo declara |
| `PropertyInput` | El control de una propiedad del CRM (campo `Forms.property`) |
| `submit()` | Envía desde el código |
| `change(name, value)` | Pone el valor de un campo desde el código |

Todos los controles llevan `name` (tiene que existir en el esquema y ser del
tipo que el control acepta: se revisa al compilar), `label` y `onChange?`.

Cómo se comporta:

- Los valores viven en Olibia mientras la persona escribe. La app los recibe
  al enviar, ya validados contra el esquema; un campo opcional vacío no
  aparece en `values`.
- Si la validación falla, el error se pinta debajo del campo y `onSubmit` no
  corre. Los mensajes salen en el idioma de quien mira (español o inglés).
- `validate` corre después de la validación del esquema y devuelve los
  errores por campo.

Tipos exportados: `FormSchema`, `FormValues`, `FormErrors`, `FormValidator`,
`FormApi`, `FormField`, `FieldKind`, `FieldDef`, `FieldNames`,
`StringField`, `NumberField`, `CurrencyField`, `BooleanField`,
`DateTimeField`, `PlainDateField`, `RecordField`, `UserField`,
`PropertyField`, `FormComponentProps`, `SubmitButtonProps`, `InputProps`,
`SelectOption`, `FormControl`.

### Contexto

```ts
useAppContext(): AppContext
```

Quién mira y dónde está montado el lugar. Se actualiza solo.

```ts
interface AppContext {
  app: { id: string; slug: string; version: string };
  user: { id: string; name?: string; email?: string; role?: string; teamIds?: string[] };
  workspace: { id: string };
  record?: { object: string; recordId: string };          // dentro de un registro
  object?: string;                                        // en una acción de objeto
  selection?: { object: string; recordIds: string[] };    // en una acción masiva
  theme: 'light' | 'dark';
  locale: string;
  platform: 'web';
  dev: boolean;                                           // corre desde `olibia dev`
}
```

Las pestañas y los widgets reciben además `{ recordId, object }` como
propiedades.

### Datos: hooks

Leen con los permisos de quien mira y solo los campos pedidos. Suspenden
mientras esperan: el lugar muestra la carga. Un error sube al límite de
errores más cercano.

```ts
useRecord(target?: { object?: string; id?: string; fields?: string[] }): { record: RecordRow | null; invalidate(): void }
useRecords(query: RecordsQueryInput): { rows: RecordRow[]; total: number | null; page: number; pageSize: number; invalidate(): void }
useAggregate(aggregate: AggregateInput): { points: { key: string; label: string; value: number }[]; total: number | null; invalidate(): void }
useAsyncCache(loaders: Record<string, (() => Promise<T>) | [fn, ...args]>): { values: Record<string, T>; invalidate(key?: string): void }
```

- `useRecord`: sin argumentos lee el registro abierto. Con `object` e `id`,
  cualquier otro. Vuelve a leer cuando el registro abierto cambia.
- `useRecords`: registros de un objeto, con los filtros de las vistas.
- `useAggregate`: contar, sumar, promediar, mínimo o máximo; con `groupBy`,
  por grupo y con grano de fecha.
- `useAsyncCache`: guarda el resultado de funciones asíncronas por clave.
  Todas las claves cargan a la vez.
- `invalidate`: vuelve a leer. Lo ya leído se sigue mostrando hasta que llega
  lo nuevo.

Dos componentes que piden lo mismo comparten el pedido. Los hooks de datos
de un mismo componente esperan uno tras otro; los de componentes distintos y
las claves de un mismo `useAsyncCache` cargan a la vez.

```ts
interface RecordsQueryInput {
  object: string;
  filters?: { field: string; operator: FilterOperator; value?: JsonValue }[];
  filterMatch?: 'all' | 'any';
  sort?: { field: string; dir: 'asc' | 'desc' }[];
  search?: string;
  fields?: string[];
  limit?: number;
  page?: number;
  relatedTo?: { object: string; recordId: string; relation: string };
}

interface AggregateInput {
  object: string;
  filters?: { field: string; operator: FilterOperator; value?: JsonValue }[];
  filterMatch?: 'all' | 'any';
  groupBy?: { field: string; grain?: 'day' | 'week' | 'month' | 'quarter' | 'year' };
  measure: { type: 'count' | 'sum' | 'average' | 'min' | 'max'; field?: string };
}

interface RecordRow { id: string; values: Record<string, JsonValue> }
```

`FilterOperator` son los 21 operadores del catálogo: `contains`,
`does_not_contain`, `starts_with`, `ends_with`, `is`, `is_not`, `in`,
`not_in`, `includes`, `includes_none`, `greater_than`, `less_than`, `before`,
`after`, `older_than_days`, `within_last_days`, `between`, `empty`,
`not_empty`, `has_connection`, `has_no_connection`.

### Datos: funciones

```ts
getRecord(target: { object: string; id: string; fields?: string[] }): Promise<RecordRow | null>
queryRecords(query: RecordsQueryInput): Promise<{ rows: RecordRow[]; total: number | null; page: number; pageSize: number }>
aggregateRecords(aggregate: AggregateInput): Promise<{ points: {...}[]; total: number | null }>
updateRecord(input: { object: string; id: string; values: RecordValues }): Promise<RecordRow>
createRecord(input: { object: string; values: RecordValues }): Promise<RecordRow>
runAction(key: string, input?: RecordValues, options?: { dryRun?: boolean }): Promise<{ status: 'done' | 'dry_run'; result: JsonValue }>
refresh(): Promise<void>
runRecordBatches(recordIds: readonly string[], run: (batch: string[], index: number) => void | Promise<void>, options?: { batchSize?: number }): Promise<BatchSummary>
```

- `getRecord`, `queryRecords`, `aggregateRecords`: lo mismo que los hooks,
  fuera de un componente.
- `updateRecord`, `createRecord`: escriben con los permisos de quien mira.
  Están disponibles: Olibia hace la escritura y devuelve el registro. Después,
  lo que los hooks leyeron de ese objeto se vuelve a leer solo.
- `runAction`: corre una acción del catálogo de Olibia (`crm.note.create`,
  `crm.task.create`, `crm.email.send`, `crm.record.link`, `custom.<id>`), con
  los permisos de quien mira. Está disponible. `dryRun` ensaya sin escribir
  (`sin backend`).

Las tres fallan con un `OlibiaError` cuyo `code` dice por qué: `forbidden`
(la persona no puede), `scope_missing` (la app no declaró el alcance),
`invalid` (un valor que Olibia no acepta), `not_found` (el registro o la
acción no existen), `rate_limited` o `timeout`.
- `refresh`: vuelve a leer todo, lo de los hooks y las consultas que corre
  Olibia.
- `runRecordBatches`: procesa una selección de a tandas de hasta 250
  registros, una tras otra. Una tanda que falla no corta las demás:
  `BatchSummary` es `{ total, succeeded, failed, errors }`.

Todos los pedidos vencen a los 30 segundos con `OlibiaError('timeout')`.

### Datos: consultas que corre Olibia

```ts
recordsQuery(spec: RecordsQueryInput): RecordsQuery
aggregateQuery(spec: AggregateInput): AggregateQuery
row(field: string, options?: { format?: ValueFormat; fallback?: string }): ValueRef
template(text: string): ValueTemplate
```

- `recordsQuery`: una consulta para la propiedad `query` de `Table` o
  `List`. Olibia la corre y pagina en el servidor; las filas nunca llegan al
  código de la app.
- `aggregateQuery`: un agregado para la propiedad `query` de `Chart`.
- `row`: el valor de un campo de la fila que se pinta. Para los textos de
  `List`.
- `template`: un texto con huecos que completa Olibia, como
  `{{row.name}} · {{row.city}}`.

`ValueFormat`: `auto`, `raw`, `number`, `compact`, `currency`, `percent`,
`date`, `datetime`, `relative`.

### Ajustes (uso)

```ts
Settings.useSettings<S extends SettingsSchema>(schema: S): SettingsValues<S>
Settings.getSettings<S extends SettingsSchema>(schema: S): Promise<SettingsValues<S>>
Settings.setSettings<S extends SettingsSchema>(schema: S, values: Partial<SettingsValues<S>>): Promise<void>
Settings.useForm<S extends SettingsSchema>(schema: S): SettingsFormApi<S>
```

- `Settings.useSettings`: los ajustes del espacio. Suspende la primera vez y
  se actualiza cuando la app los cambia.
- `Settings.getSettings`, `Settings.setSettings`: leer y guardar fuera de un
  componente. Solo quien administra el espacio puede guardar.
- `Settings.useForm`: los controles de la página de ajustes. Devuelve `Form`,
  `TextInput`, `NumberInput`, `Toggle`, `Checkbox`, `Combobox`, `RadioGroup` y
  `UserCombobox`. Cada cambio se guarda solo: no hay botón.

Este `Settings` es otro objeto que el de `olibia`: el de `olibia` declara, el
de `olibia/client` usa.

### Servidor

```ts
fetch(url: string, options?: { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; headers?: Record<string, string>; body?: JsonValue; connection?: string; timeoutMs?: number }): Promise<{ status: number; ok: boolean; body: JsonValue }>
callServerFunction(fn: string, args?: readonly JsonValue[]): Promise<JsonValue>
```

- `fetch`: un pedido firmado a un host de `permittedHosts.fetch`. Olibia
  valida el destino, firma el pedido y agrega un token corto de quien mira y
  la credencial de `connection`. `sin backend`: una app subida recibe
  `UnavailableError`.
- `callServerFunction`: llama una función de servidor por su nombre. No se
  usa a mano: el CLI reemplaza cada importación de un `*.server.ts` por una
  llamada a esta. `sin backend`: una app subida recibe
  `ServerFunctionsUnavailableError`.

## `olibia/server`

Lo que usa el código de un `*.server.ts`, de un webhook o de un evento. Casi
todo es `sin backend`: fuera de un servidor que lo corra, cada función falla
con `ServerFunctionsUnavailableError` (código
`server_functions_unavailable`). Las excepciones son `timingSafeEqual` y la
red y el entorno (`fetch`, `Request`, `Response`, `Headers`, `process`), que
funcionan donde sea que corra el código.

### La red y el entorno

```ts
fetch(input: string | URL | Request, init?: RequestInit): Promise<Response>
new Request(input: string | URL | Request, init?: RequestInit)
new Response(body?: BodyInit | null, init?: ResponseInit)
Response.json(data: unknown, init?: ResponseInit): Response
new Headers(init?: HeadersInit)
process.env: Readonly<Record<string, string | undefined>>
```

Dentro de una app no hay `fetch` ni `process` globales: el `tsconfig.json` de
la app es uno solo y, si existieran, el código del cliente también podría
usarlos. Por eso un archivo de servidor los importa:

```ts
import { fetch, process } from 'olibia/server';

export default async function saldo(recordId: string): Promise<number> {
  const response = await fetch(`https://${process.env.BILLING_HOST}/saldos/${recordId}`);
  const { saldo } = await response.json<{ saldo: number }>();
  return saldo;
}
```

- `fetch`: un pedido HTTP desde el servidor, a cualquier host. Es el de la
  plataforma donde corre el código. No es el `fetch` de `olibia/client`, que
  es el pedido firmado desde el navegador.
- `Request`, `Response`, `Headers`: las clases de la plataforma, con sus
  tipos. Sirven como valor (`new Response(...)`) y como tipo
  (`request: Request`). `response.json<T>()` devuelve el tipo que se le pida.
- `process.env`: las variables de entorno, de solo lectura. Las de `.env` en
  `olibia dev`; los secretos de la app en Olibia (`sin backend`).

Los tipos son propios del paquete: no dependen de `lib: ["DOM"]` ni de
`@types/node`. Cubren lo de uso corriente; no traen `FormData`, `Blob` ni
cuerpos por tramos.

### Lo que da Olibia

```ts
getUserToken(): Promise<string>
getAppToken(): Promise<string>
getCurrentUser(): Promise<ServerUser>
kv.get<T>(key: string): Promise<T | null>
kv.set(key: string, value: JsonValue, options?: { ttlSeconds?: number }): Promise<void>
kv.delete(key: string): Promise<void>
getWorkspaceConnection(key: string): Promise<Connection>
getUserConnection(key: string): Promise<Connection>
createWebhookHandler(input: { fileName: string; externalId?: string }): Promise<WebhookHandlerInfo>
updateWebhookHandler(id: string, input: { fileName?: string; externalId?: string }): Promise<WebhookHandlerInfo>
deleteWebhookHandler(id: string): Promise<void>
listWebhookHandlers(): Promise<WebhookHandlerInfo[]>
Settings.getSettings<S>(schema: S): Promise<SettingsValues<S>>
Settings.setSettings<S>(schema: S, values: Partial<SettingsValues<S>>): Promise<void>
timingSafeEqual(a: string | Uint8Array, b: string | Uint8Array): boolean
```

- `getUserToken`: un token corto de quien disparó la función, para llamar a
  la API de Olibia como esa persona.
- `getAppToken`: un token de la app, con los alcances aprobados.
- `getCurrentUser`: quién disparó la función.
- `kv`: clave y valor, por app y por espacio.
- `getWorkspaceConnection`, `getUserConnection`: una conexión declarada en
  `olibia.config.ts`, con el valor cargado en Olibia.
- `createWebhookHandler` y las otras tres: gestionan los webhooks entrantes.
- `Settings`: los ajustes de la app, desde el servidor.
- `timingSafeEqual`: compara sin delatar por el tiempo cuánto se parecen dos
  valores. Para revisar la firma de un webhook.

Tipos exportados: `Request`, `Response`, `Headers`, `RequestInit`,
`ResponseInit`, `HeadersInit`, `BodyInit`, `ServerProcess`, `ServerUser`,
`Connection`, `KvStore`, `KvSetOptions`,
`WebhookHandlerInfo`, `WebhookHandler` (lo que exporta por defecto un
`*.webhook.ts`: `(request: Request) => Response | Promise<Response>`),
`AppEvent`, `AppEventHandler` (lo que exporta por defecto un archivo de
`src/app/events/`), `ServerRuntime`.

También exporta `SERVER_GLOBAL` (`'__OLIBIA_SERVER__'`): ver
[Contrato con el CLI](#contrato-con-el-cli).

## `olibia/testing`

Pinta una app a un árbol, sin navegador y sin Olibia. Arranca el mismo
runtime que corre dentro de Olibia y hace de anfitrión sobre un canal de
mensajes de verdad. Necesita Node 20.19 o superior.

```ts
createTestHost(options?: TestHostOptions): Promise<TestHost>
render(Page: () => ReactNode, options?: RenderOptions): Promise<{ host: TestHost; root: TestRoot; dispose(): Promise<void> }>
```

- `createTestHost`: arranca una app. `options.app` lleva lo mismo que
  `registerApp`: `{ extensions, pages, settings }`.
- `render`: pinta un componente como si fuera una página y devuelve su árbol.

`TestHostOptions`:

| Opción | Qué es |
| --- | --- |
| `app` | La app: `{ extensions?, pages?, settings? }` |
| `bundle` | O el código ya compilado, como texto |
| `context` | Quién mira (se mezcla con un contexto de prueba) |
| `environment` | `{ theme, locale }` |
| `dev` | Si la app corre como desde `olibia dev` |
| `handlers` | Las respuestas a los pedidos de la app, por nombre: `'data.get'`, `'data.query'`, `'data.aggregate'`, `'data.update'`, `'data.create'`, `'action.run'`, `'fetch.signed'`, `'server.call'`, `'ui.confirm'`. Lanzar un `OlibiaError` responde con su código |
| `settings` | Los ajustes guardados del espacio |
| `waitTimeoutMs` | Cuánto espera `waitFor` (2000 por defecto) |

Sin una respuesta de prueba, los pedidos de datos responden `unavailable`,
`server.call` responde `server_functions_unavailable` y `ui.confirm` acepta.

`TestHost`:

| Miembro | Qué hace |
| --- | --- |
| `ready` | Lo que la app avisó al cargar: `{ protocol, runtime, react, catalog, surfaces }` |
| `openPage(slug, context?)` | Abre una página y espera su primer pintado. Devuelve un `TestRoot` |
| `openExtension(id, context?)` | Lo mismo para una pestaña o un widget. El registro va en `context.record` |
| `openSettings(context?)` | Lo mismo para la página de ajustes |
| `invoke(id, context?)` | Corre una acción. Termina cuando termina su `onTrigger` |
| `dialogs`, `nextDialog()` | Los diálogos abiertos, y esperar al próximo |
| `closeDialog(root)` | Cierra un diálogo como si lo cerrara la persona |
| `requests`, `requestsOf(nombre)` | Los pedidos que hizo la app |
| `toasts`, `navigations` | Los avisos y los destinos pedidos |
| `storedSettings` | Los ajustes guardados |
| `setEnvironment({ theme, locale })` | Cambia el tema o el idioma |
| `waitFor(condición)` | Espera a que se cumpla algo. Se revisa con cada mensaje de la app |
| `settle()` | Deja que la app termine lo que tenía en curso |
| `errors` | Los errores de carga |
| `dispose()` | Cierra todo. Hay que llamarlo al terminar la prueba |

`TestRoot`:

| Miembro | Qué hace |
| --- | --- |
| `tree`, `nodes` | El árbol pintado y todos sus nodos (`{ id, type, props, events, children }`) |
| `toJSON()` | El árbol sin ids, para comparar |
| `byType(tipo)`, `allByType(tipo)` | Buscar por tipo de nodo (`'button'`, `'table'`) |
| `byText(texto)`, `text()` | Buscar por texto, y todo el texto |
| `find(fn)`, `findAll(fn)` | Buscar con una función |
| `click(nodo)` | Dispara `onClick` |
| `submit(nodo, valores)` | Dispara `onSubmit` de un formulario |
| `change(nodo, valor)` | Dispara `onChange` de un campo |
| `rowClick(nodo, { id, values })` | Dispara `onRowClick` |
| `fire(nodo, evento, carga?)` | Dispara cualquier evento |
| `setContext(contexto)` | Cambia el contexto (por ejemplo, otro registro) |
| `setVisible(bool)`, `resync()`, `close()` | Ocultar, pedir el árbol entero y cerrar |
| `waitFor(condición)` | Espera a que el árbol cumpla algo |
| `errors` | Los errores de pintado |
| `treeErrors` | Lotes que el protocolo rechazó. Tiene que quedar vacío |

Un hook de datos que resuelve tarda unos 300 ms en pintarse: React espera
ese tiempo antes de reemplazar una carga que acaba de mostrar. En las pruebas
se usa `waitFor`. Dentro de Olibia pasa lo mismo.

## Lo que responde «todavía no»

Todo esto tiene tipos y se puede escribir hoy. Lo que cambia es qué responde
Olibia hasta que exista el backend.

| Exportación | Qué pasa hoy | Depende de |
| --- | --- | --- |
| `fetch` (`olibia/client`) | `UnavailableError` (`unavailable`) | Épica 65, etapa 1 |
| `callServerFunction` y cualquier importación de un `*.server.ts` | `ServerFunctionsUnavailableError` en una app subida. En `olibia dev` corre en la máquina de quien programa | Épica 65, etapa 2 |
| `olibia/server`: tokens, `kv`, conexiones, webhooks y ajustes | `ServerFunctionsUnavailableError` fuera de `olibia dev` | Épica 65 |
| `olibia/server`: `fetch`, `Request`, `Response`, `Headers`, `process`, `timingSafeEqual` | Funcionan donde corra el código | Nada |
| `runAction(..., { dryRun: true })` | Lo que responda el anfitrión; hoy `unavailable` | La API de acciones |
| `Settings.setSettings`, `Settings.useForm` | Guardan en el navegador de quien administra (maqueta del anfitrión) | Épica 64 |
| Conexiones de `olibia.config.ts` | Se declaran y viajan en el manifiesto; nadie las lee todavía | Épica 65 |

El SDK no decide qué está disponible: manda el pedido y devuelve el código
que responde Olibia. Cuando el backend exista no hay que cambiar el código de
la app.

## Contrato con el CLI

**La entrada del paquete de la app.** El CLI genera una entrada que importa
cada extensión, cada página y los ajustes, y llama una vez a `registerApp`:

```ts
import { registerApp } from 'olibia';
import extension0 from './src/app/extensions/iniciar/extension.tsx';
import page0 from './src/app/pages/resumen/page.tsx';
import settingsSchema from './src/app/settings/schema.ts';
import settingsPage from './src/app/settings/page.tsx';

registerApp({
  extensions: [extension0],
  pages: { resumen: page0 },
  settings: { schema: settingsSchema, page: settingsPage },
  catalog: '<catalog.sha256 de components.json>'
});
```

Si el código carga y no llama a `registerApp`, el runtime avisa un error de
carga. `registerApp` se llama una sola vez.

**Los externos.** El paquete de la app es un IIFE sin `react` ni el SDK. Cada
importación sale del global `__OLIBIA_SDK__`:

| Import | Global |
| --- | --- |
| `react` | `__OLIBIA_SDK__.React` |
| `react/jsx-runtime` | `__OLIBIA_SDK__.jsxRuntime` |
| `olibia` | `__OLIBIA_SDK__.shared` |
| `olibia/client` | `__OLIBIA_SDK__.client` |

`react/jsx-dev-runtime` no existe en el runtime. `olibia/server` y
`olibia/testing` no se importan desde el código del cliente.

**Las funciones de servidor.** En el código del cliente, cada `*.server.ts`
se reemplaza por:

```ts
import { callServerFunction } from 'olibia/client';
export default (...args) => callServerFunction('<nombre>', args);
```

El nombre es el que el CLI escribe en `server.functions` del manifiesto.
Solo cruza JSON.

**Lo que el CLI lee del paquete.**

- `components.json`: `catalog.sha256` (la huella para el manifiesto y para
  `registerApp`), `icons`, `iconColors`, `formats`, `filterOperators`,
  `limits` (los topes del protocolo, que son los que valen para una app del
  SDK: `nodesPerRoot`, `treeDepth`, `childrenPerNode`, `literalRows`,
  `clientBundleBytes` y el resto de `LIMITS`; no los de las apps en JSON que
  arma Oli), `rules`, `designRules`, `slotNodeType`, `exports` (los atajos
  como `Typography.Title` y los controles de `useForm`, con el nodo que
  arman) y `components` (por nodo: `name`, `type`, `category`, `summary`,
  `useWhen`, `avoid`, `placements`, `events`, `slots`, `defaults`,
  `textProp`, `renames` y `props`, el JSON Schema de las propiedades tal como
  viajan).
- `package.json`: la versión, para `sdk.version` del manifiesto.
- `SDK_INFO` trae lo mismo ya armado: `{ version, runtime, protocol, catalog }`.

**Los tipos del proyecto.** `.olibia/register.d.ts` aumenta `Register` de
`olibia` con `pageSlug` y `recordTabId` (ver [Tipos del
proyecto](#tipos-del-proyecto)). Sin páginas o sin pestañas, la unión es
`never`.

**El `tsconfig.json` de una app.** `jsx: "react-jsx"`,
`moduleResolution: "bundler"`, `strict`, `lib: ["ES2022"]`,
`types: ["olibia/globals"]` e
`include: ["src", "olibia.config.ts", ".olibia/*.d.ts"]`. La carpeta
`.olibia` hay que nombrarla con su patrón: TypeScript no entra a una carpeta
que empieza con punto si solo se nombra la carpeta, y sin ese archivo los
destinos no se revisan. `olibia/globals` declara solo lo que existe
dentro de Olibia (`console`, los temporizadores, `queueMicrotask`,
`structuredClone`, `crypto.randomUUID`, `URL`, `TextEncoder`): con eso,
`document`, `window`, `process`, `localStorage` o el `fetch` global fallan al
compilar. Vale también para los archivos de servidor, que comparten ese
`tsconfig.json`: su red y su entorno se importan de `olibia/server` (ver
[La red y el entorno](#la-red-y-el-entorno)).

**El binario.** `bin/olibia.js` importa `dist/cli/cli.js` y, si exporta
`run`, llama `run(process.argv.slice(2))` y usa el número que devuelve como
código de salida. Si no exporta `run`, importarlo alcanza. Al compilar el
paquete `olibia`, `scripts/build.mjs` copia a `dist/cli/` la carpeta donde
vive la exportación `./bundle` de `@olibia-internal/cli`
(`packages/cli/dist/bundle/`). Si esa carpeta no existe todavía, deja un
marcador que dice la versión y los comandos previstos, y lo avisa al
compilar. Lo que el CLI deja como externo en su bundle lo declara
`packages/sdk/package.json`: `esbuild` y `fflate` como dependencias, y
`typescript` como dependencia de pares opcional (el CLI usa el del proyecto
de la app para revisar tipos). Una prueba del paquete revisa que todo lo que
el bundle importa esté declarado.

**El servidor en `olibia dev`.** Antes de correr el código de servidor, el
CLI pone en `globalThis.__OLIBIA_SERVER__` un objeto `ServerRuntime` (tipo
exportado por `olibia/server`): `getUserToken`, `getAppToken`,
`getCurrentUser`, `kv`, `getWorkspaceConnection`, `getUserConnection`,
`webhooks` (`create`, `update`, `delete`, `list`) y `settings` (`get`,
`set`). Lo que el CLI no pueda dar en local tiene que lanzar
`ServerFunctionsUnavailableError`.

## Contrato con el anfitrión

**El archivo del runtime.** `packages/runtime/dist/runtime.v1.<huella>.js`:
un solo IIFE con React, el reconciliador, el planificador y el cliente del
SDK. `packages/runtime/dist/runtime-manifest.json` dice cuál es:

```json
{
  "file": "runtime.v1.<10 hex>.js",
  "sha256": "<64 hex>",
  "bytes": 191000,
  "protocol": 1,
  "runtime": "1.0.0",
  "major": 1,
  "react": "19.3.1",
  "reconciler": "0.34.0",
  "scheduler": "0.28.0",
  "catalog": "<huella del catálogo>",
  "global": "__OLIBIA_SDK__"
}
```

**El arranque.** Dentro del Worker, el archivo espera un solo mensaje con el
puerto transferido (`event.ports[0]`; el contenido del mensaje no importa).
Lo primero que tiene que llegar por ese puerto es el `LoadMessage` del
protocolo (`{ type: 'olibia.app.load', bundle, environment, dev }`). El
runtime evalúa el código con una URL de blob e `importScripts`, y responde
`ready` o un `root.error` con `code: 'load_error'` y `root: ''`. En
desarrollo (`dev: true`) copia la consola de la app en avisos `log`.

`ready.surfaces` lista los lugares que el código registró, con la misma
forma que usa el manifiesto: `page:<slug>` y `<tipo>:<id>` (por ejemplo
`record-tab:cobranza`). Los ajustes no aparecen ahí. Con `dispose`, el
runtime cierra todas las raíces, cancela lo pendiente y cierra el Worker.

**Los tipos de nodo.** Los 22 del catálogo más `stack`, `grid`, `divider`,
`avatar`, `image`, `link`, `descriptionList`, `descriptionItem` y `loading`.
El texto suelto viaja como un nodo `text` con `content`. Mientras un hook de
datos espera, la raíz tiene un solo nodo `loading`.

**Lo que el árbol lleva además del catálogo** (constantes y tipos en
`packages/protocol/src/components.ts`):

| Convención | Cómo viaja |
| --- | --- |
| Ranura con nombre | Un hijo de tipo `#slot` con `{ name }` (las `actions` de `section`). Sus hijos son el contenido de la ranura |
| Consulta que corre Olibia | `query: { $query: 'records', spec }` en `table` y `list`; `{ $query: 'aggregate', spec }` en `chart`. `spec` es `RecordsQuerySpec` o `AggregateSpec` |
| Datos propios | `rows: [{ id, ...campos }]` en `table` y `list`; `points: [{ key?, label, value }]` en `chart` |
| Nombre de un campo | `key` (el SDK lo llama `name`) |
| Controles nuevos de `field` | `input`: además de los del catálogo, `radio`, `user` y `record` |
| Opciones de `field` | Textos o `{ value, label }` |
| Extras de `field` | `format` (`email`, `tel`, `url`), `min`, `max`, `object`, `error` (el mensaje debajo del campo) y `assign: { rev, value }` (cuando `rev` cambia, el anfitrión reemplaza el valor del campo) |
| Formulario de ajustes | `form` con `autosave: true` y sin `submitLabel` |
| Enlace | `link` con `href` (hacia afuera) o con `to` (un `Destination`) |

**Los eventos.** `event.dispatch { root, node, name, payload }`:

| Evento | `payload` |
| --- | --- |
| `onClick` | nada |
| `onRowClick` | `{ id, values }`, con solo las columnas declaradas |
| `onSubmit` | `{ values }`, por la `key` de cada campo |
| `onChange` | `{ value }` |

Un evento de un nodo que ya no está, o que dejó de escuchar, responde
`not_found`. Si la función de la app lanza, responde `internal` (o el código
del `OlibiaError` que lanzó).

**El árbol.**

- Un `tree.commit` por cada confirmación de React. `seq` empieza en 1 y sube
  de a uno por raíz.
- El primer lote de una raíz sale siempre, aunque esté vacío (`ops: []`): así
  el anfitrión sabe que la raíz ya pintó. Después, una confirmación que no
  cambia nada no manda nada.
- Una foto (`tree.snapshot`) también consume un `seq`: después de una foto
  con `seq: n`, el lote siguiente es `n + 1`. El anfitrión reemplaza el árbol
  y sigue desde ahí.
- Un nodo que React mueve o vuelve a mostrar se quita (`r`) y se crea otra
  vez con el mismo id.
- Con la raíz oculta, los cambios se juntan y salen en un solo lote al
  volver. Si pasan de 1000 cambios, al volver va una foto.
- Un lote de más de 5000 cambios sale como foto.
- Después de `root.close` no sale nada más de esa raíz.

**Las acciones.** `invoke.start { invocation, extension, context }` corre el
`onTrigger` y responde cuando su promesa termina. El registro va en
`context.record`, la selección en `context.selection` y el objeto en
`context.object`. Una extensión que no existe o que no es una acción responde
`not_found`.

**Los diálogos.** El id del diálogo lo crea la app (`d1`, `d2`...). Tras
responder `dialog.open`, el anfitrión abre una raíz con
`surface: { kind: 'dialog', dialog }`. Para cerrarlo manda `dialog.closed`
(eso cumple la promesa de `showDialog`) y `root.close`.

**El dueño.** `owner` es `{ invocation }` mientras corre una acción y
`{ root }` en lo demás. Después de un `await` el runtime no puede saberlo con
certeza: toma la acción que sigue en curso o, si no hay, el último lugar
abierto o tocado.

**La huella del catálogo.** `ready.catalog` es la huella con la que se
compiló la app. Se calcula sobre `native-app-manifest.json` así:
`sha256(JSON.stringify(JSON.parse(texto)))`. No depende del formato del
archivo.

**Los mensajes de ejemplo.** `packages/runtime/fixtures/sample-session.json`
es una sesión real grabada mensaje por mensaje (`{ from: 'app' | 'host',
message }`): carga, pintado, eventos, una acción con confirmación y diálogo,
lecturas, escrituras, una raíz oculta, una foto, un error de pintado y el
cierre. La prueba `fixtures.test.tsx` del runtime la vuelve a grabar con
`UPDATE_FIXTURES=1` y revisa que cada mensaje pase el analizador del
protocolo y que cada lote pase el reductor del árbol.

## Lo que no entra en esta versión

Lo siguiente está en el diseño del SDK y no está hecho en este paquete:

| Pieza | Por qué |
| --- | --- |
| `objects` como predicado | El manifiesto solo lleva valores fijos: Olibia decide dónde mostrar la extensión sin arrancar el código. Hoy `objects` es un slug o una lista |
| `olibia/lint` | Son reglas de ESLint. No se pidieron en esta entrega |
| Varios hooks de datos de un mismo componente, a la vez | Con Suspense, el segundo hook empieza cuando el primero termina. Se resuelve con `useAsyncCache`, o separando los hooks en componentes |
| Aviso con avance en `runRecordBatches` | El aviso con progreso es de la versión 1.1. La función devuelve el resumen al terminar |
| 23 operadores de filtro | El catálogo trae 21. El SDK tipa los del catálogo |

Lo que la comparativa marca `v1.1`, `después` o `fuera` no está: `Json`,
embudo, `Widget.*`, panel lateral, menú de acciones, selección múltiple,
`Forms.array`, texto con formato, `InputGroup`, `WithState`, subir archivos,
aviso con progreso, copiar al portapapeles, rutas dentro de una página y los
bloques de workflow.
