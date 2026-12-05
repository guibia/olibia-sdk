// Lo que el paquete `olibia` toma del runtime: los tipos del cliente, el
// arranque y el anfitrión de prueba. El archivo que corre en el Worker sale
// de `worker.ts`.

export { bootRuntime, forwardConsole, parseLoadMessage } from './boot';
export type { BootHandle, BootOptions, ConsoleLike } from './boot';
export { Bridge } from './bridge';
export type { PortLike } from './bridge';
export { SDK_GLOBAL, installSdkGlobal, sdkGlobal } from './global';
export type { OlibiaSdkGlobal } from './global';
export { portOf } from './port';
export { createRuntime, DEFAULT_HIDDEN_BUFFER_OPS } from './runtime';
export type { Runtime, RuntimeOptions } from './runtime';
export { RUNTIME_VERSION } from './version';
export { CATALOG_HASH, CATALOG_SCHEMA_VERSION, NODE_SPECS } from './client/catalog.generated';
export type { NodeSpec, NodeType } from './client/catalog.generated';
export { REACT_VERSION } from './tree/renderer';
export { FakeHost, FakeRoot } from './testing/fakeHost';
export type { FakeHostOptions, HostHandlers, RecordedRequest, TreeNode } from './testing/fakeHost';

export type { ClientApi } from './client/api';
export * from './client/types';
