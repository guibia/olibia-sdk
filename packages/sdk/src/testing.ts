// `olibia/testing`: pinta una app a un árbol, sin navegador y sin Olibia.
//
// Arranca el mismo runtime que corre dentro de Olibia y hace de anfitrión:
// abre lugares, dispara eventos, corre acciones y contesta los pedidos de
// datos con lo que la prueba le diga.

import type { ReactNode } from 'react';
import {
  FakeHost,
  type FakeHostOptions,
  type FakeRoot,
  type HostHandlers,
  type RecordedRequest,
  type TreeNode
} from '@olibia-internal/runtime';
import type { AppContext } from '@olibia-internal/protocol';

// Los tipos del puente que aparecen en las firmas de un Olibia de prueba.
export type {
  AppContext,
  AppEnvironment,
  AppEventPayloads,
  AppMessage,
  AppRequestName,
  AppRequestPayloads,
  AppResponsePayloads,
  HostEventName,
  HostEventPayloads,
  HostRequestName,
  HostRequestPayloads,
  JsonValue,
  NodeId,
  NodeProps,
  RecordValues,
  SnapshotNode,
  SurfaceRef
} from '@olibia-internal/protocol';
export type { AppRegistration } from '@olibia-internal/runtime/shared';

/** Un Olibia de prueba con una app adentro. */
export type TestHost = FakeHost;
/** Un lugar abierto de la app: su árbol y cómo dispararle eventos. */
export type TestRoot = FakeRoot;
/** Un nodo del árbol pintado. */
export type TestNode = TreeNode;
export type TestHostOptions = FakeHostOptions;
/** Las respuestas de prueba a los pedidos de la app, por nombre del pedido (`data.get`, `action.run`). */
export type TestHandlers = HostHandlers;
export type TestRequest = RecordedRequest;

/**
 * Arranca una app en un Olibia de prueba. `app` lleva lo mismo que la app
 * registra: sus extensiones, sus páginas por slug y sus ajustes.
 *
 * ```ts
 * const host = await createTestHost({
 *   app: { extensions: [cobranza], pages: { resumen } },
 *   handlers: { 'data.get': () => ({ record: { id: 'rec_1', values: { name: 'Acme' } } }) }
 * });
 * const tab = await host.openExtension('cobranza', { record: { object: 'company', recordId: 'rec_1' } });
 * await tab.click(tab.byType('button'));
 * await host.dispose();
 * ```
 */
export const createTestHost = (options: TestHostOptions = {}): Promise<TestHost> => FakeHost.start(options);

export interface RenderOptions extends Omit<TestHostOptions, 'app' | 'bundle'> {
  /** El contexto del lugar donde se pinta (por ejemplo, el registro abierto). */
  rootContext?: Partial<AppContext>;
}

export interface RenderResult {
  host: TestHost;
  root: TestRoot;
  /** Cierra el Olibia de prueba. */
  dispose: () => Promise<void>;
}

/**
 * Pinta un componente como si fuera una página de la app y devuelve su árbol.
 *
 * ```ts
 * const { root, dispose } = await render(() => <Saldo recordId="rec_1" />);
 * expect(root.byText('Saldo en COP')).toBeDefined();
 * await dispose();
 * ```
 */
export const render = async (Page: () => ReactNode, options: RenderOptions = {}): Promise<RenderResult> => {
  const { rootContext, ...hostOptions } = options;
  const host = await FakeHost.start({
    ...hostOptions,
    app: { pages: { test: { name: 'Test', Page } } }
  });
  const root = await host.openPage('test', rootContext);
  return { host, root, dispose: () => host.dispose() };
};
