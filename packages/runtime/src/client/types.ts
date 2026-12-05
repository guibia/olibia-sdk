// Los tipos públicos de `olibia/client`, juntos en un solo lugar.

export type {
  AggregateSpec,
  AppContext,
  AppEnvironment,
  AppResponsePayloads,
  ConfirmVariant,
  Destination,
  DialogSize,
  ErrorCode,
  JsonValue,
  LiteralPoint,
  LiteralRow,
  NodeEventName,
  NodeEventPayloads,
  RecordFilter,
  RecordRow,
  RecordSort,
  RecordValues,
  RecordsQuerySpec,
  SurfaceRef,
  ToastVariant
} from '@olibia-internal/protocol';

export type * from './components.generated';
export type { LinkProps, NodeComponent, OlibiaLinkProps, StatusBadgeProps, TypographyProps } from './components';
export type {
  ActionResult,
  AggregateData,
  AggregateInput,
  AggregateResult,
  AsyncCacheResult,
  AsyncLoader,
  AsyncValue,
  BatchOptions,
  BatchSummary,
  RecordFilterInput,
  RecordResult,
  RecordTarget,
  RecordsPage,
  RecordsQueryInput,
  RecordsResult
} from './data';
export type {
  BooleanField,
  CurrencyField,
  DateTimeField,
  FieldDef,
  FieldKind,
  FieldNames,
  FormErrors,
  FormField,
  FormSchema,
  FormValidator,
  FormValues,
  NumberField,
  PlainDateField,
  PropertyField,
  RecordField,
  StringField,
  UserField
} from './formSchema';
export type { FormApi, FormComponentProps, FormControl, InputProps, SelectOption, SubmitButtonProps } from './forms';
export type { FetchOptions, FetchResponse } from './server';
export type { SettingsFormApi, SettingsFormProps } from './settings';
export type { AlertOptions, ConfirmOptions, DialogProps, ShowDialogOptions, ShowToastOptions } from './ui';
