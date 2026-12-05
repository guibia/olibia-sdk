import { sdkGlobal } from '../global';
import { defineConfig } from './config';
import {
  OlibiaError,
  ServerFunctionsUnavailableError,
  UnavailableError,
  isOlibiaError
} from './errors';
import { Extensions } from './extensions';
import type { AppRegistration, AppRegistry } from './registry';
import { Settings } from './settings';

// Lo que exporta `olibia`: lo que comparten el cliente, el servidor y el CLI.

export { defineConfig } from './config';
export type { ConnectionConfig, OlibiaConfig, Scope } from './config';
export {
  OlibiaError,
  ServerFunctionsUnavailableError,
  UnavailableError,
  isOlibiaError
} from './errors';
export { Extensions } from './extensions';
export type {
  ActionExtension,
  BulkRecordActionExtension,
  BulkRecordActionTrigger,
  CommandExtension,
  CommandTrigger,
  ExtensionDefinition,
  ObjectActionExtension,
  ObjectActionTrigger,
  PageDefinition,
  PageSlug,
  RecordActionExtension,
  RecordActionTrigger,
  RecordSurfaceProps,
  RecordTabExtension,
  RecordTabId,
  RecordWidgetExtension,
  Register
} from './extensions';
export type { AppRegistration } from './registry';
export { Settings } from './settings';
export type {
  SettingField,
  SettingKind,
  SettingValue,
  SettingsPageDefinition,
  SettingsSchema,
  SettingsShape,
  SettingsValues
} from './settings';

/**
 * Registra las extensiones, las páginas y los ajustes de la app. Lo llama una
 * sola vez la entrada que genera el CLI: no hace falta llamarlo a mano.
 */
export const registerApp = (app: AppRegistration): void => {
  const sdk = sdkGlobal();
  if (!sdk) {
    throw new UnavailableError('`registerApp` solo corre dentro de Olibia, cuando carga el código de la app.');
  }
  sdk.shared.registerApp(app);
};

/** Lo que el runtime pone en `__OLIBIA_SDK__.shared`. */
export interface SharedApi {
  Extensions: typeof Extensions;
  Settings: typeof Settings;
  defineConfig: typeof defineConfig;
  registerApp: (app: AppRegistration) => void;
  OlibiaError: typeof OlibiaError;
  UnavailableError: typeof UnavailableError;
  ServerFunctionsUnavailableError: typeof ServerFunctionsUnavailableError;
  isOlibiaError: typeof isOlibiaError;
}

/** El `olibia` de un runtime: lo mismo, con `registerApp` atado a su registro. */
export const createShared = (registry: AppRegistry): SharedApi => ({
  Extensions,
  Settings,
  defineConfig,
  registerApp: app => registry.register(app),
  OlibiaError,
  UnavailableError,
  ServerFunctionsUnavailableError,
  isOlibiaError
});
