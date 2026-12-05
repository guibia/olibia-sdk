import type * as ReactNamespace from 'react';
import type * as JsxRuntimeNamespace from 'react/jsx-runtime';
import type { ClientApi } from './client/api';
import type { SharedApi } from './shared';

// El global que el runtime deja listo antes de evaluar el código de la app.
// El paquete de la app no trae `react` ni el SDK: sus importaciones de
// `react`, `react/jsx-runtime`, `olibia` y `olibia/client` apuntan acá.

export interface OlibiaSdkGlobal {
  React: typeof ReactNamespace;
  jsxRuntime: typeof JsxRuntimeNamespace;
  /** Lo que exporta `olibia/client`. */
  client: ClientApi;
  /** Lo que exporta `olibia`. */
  shared: SharedApi;
}

export const SDK_GLOBAL = '__OLIBIA_SDK__';

type GlobalWithSdk = typeof globalThis & { [SDK_GLOBAL]?: OlibiaSdkGlobal };

/** El SDK del runtime que corre en este hilo, si hay uno. */
export const sdkGlobal = (): OlibiaSdkGlobal | undefined => (globalThis as GlobalWithSdk)[SDK_GLOBAL];

/** Pone el global y devuelve cómo dejarlo como estaba. */
export const installSdkGlobal = (sdk: OlibiaSdkGlobal): (() => void) => {
  const target = globalThis as GlobalWithSdk;
  const previous = target[SDK_GLOBAL];
  target[SDK_GLOBAL] = sdk;
  return () => {
    if (target[SDK_GLOBAL] !== sdk) return;
    if (previous === undefined) delete target[SDK_GLOBAL];
    else target[SDK_GLOBAL] = previous;
  };
};
