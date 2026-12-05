import { PROTOCOL_VERSION, RUNTIME_MAJOR } from '@olibia-internal/protocol';
import { CATALOG_HASH } from '@olibia-internal/runtime/catalog';

// La versión se escribe al compilar el paquete; sin compilar (en las pruebas
// de este repo) queda una versión de desarrollo.
declare const __OLIBIA_SDK_VERSION__: string | undefined;

/** La versión de este paquete. */
export const SDK_VERSION: string =
  typeof __OLIBIA_SDK_VERSION__ === 'string' ? __OLIBIA_SDK_VERSION__ : '0.0.0-dev';

/**
 * Con qué se compila una app: es el bloque `sdk` de su manifiesto. `catalog`
 * es la huella del catálogo de componentes de esta versión del SDK.
 */
export const SDK_INFO = {
  version: SDK_VERSION,
  /** El mayor del runtime que necesita la app. */
  runtime: RUNTIME_MAJOR,
  protocol: PROTOCOL_VERSION,
  catalog: CATALOG_HASH
} as const;
