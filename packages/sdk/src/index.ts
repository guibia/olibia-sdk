// `olibia`: lo que comparten el código del cliente, el del servidor y la
// configuración del proyecto. No pinta nada ni habla con Olibia.

export {
  Extensions,
  OlibiaError,
  ServerFunctionsUnavailableError,
  Settings,
  UnavailableError,
  defineConfig,
  isOlibiaError,
  registerApp
} from '@olibia-internal/runtime/shared';

export type {
  ActionExtension,
  AppRegistration,
  BulkRecordActionExtension,
  BulkRecordActionTrigger,
  CommandExtension,
  CommandTrigger,
  ConnectionConfig,
  ExtensionDefinition,
  ObjectActionExtension,
  ObjectActionTrigger,
  OlibiaConfig,
  PageDefinition,
  PageSlug,
  RecordActionExtension,
  RecordActionTrigger,
  RecordSurfaceProps,
  RecordTabExtension,
  RecordTabId,
  RecordWidgetExtension,
  Scope,
  SettingField,
  SettingKind,
  SettingValue,
  SettingsPageDefinition,
  SettingsSchema,
  SettingsShape,
  SettingsValues
} from '@olibia-internal/runtime/shared';

export type { AppContext, ErrorCode, ExtensionType } from '@olibia-internal/protocol';
export type { IconColor, IconName } from '@olibia-internal/runtime/client-types';

// `Register` sale con asterisco y de su propio archivo: solo así se puede
// completar desde una app con `declare module 'olibia' { interface Register {} }`.
export type * from '@olibia-internal/runtime/register';

export { SDK_INFO, SDK_VERSION } from './info';
