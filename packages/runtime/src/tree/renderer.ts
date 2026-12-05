import { createContext, version as reactVersion, type ReactNode } from 'react';
import Reconciler from 'react-reconciler';
import {
  ConcurrentRoot,
  DefaultEventPriority,
  DiscreteEventPriority,
  NoEventPriority
  // Con la extensión: sin ella, Node no encuentra el archivo cuando `olibia/testing` se carga sin empaquetar.
} from 'react-reconciler/constants.js';
import type { TreeContainer, LocalNode } from './container';
import { isTextChild, textPropOf, wireOf, type WireNode } from './wire';

// ── React hacia el árbol remoto ─────────────────────────────────────────────
//
// La configuración del reconciliador de React. No pinta nada: traduce cada
// confirmación de React a cambios del árbol de su raíz. El tipo del texto
// suelto es `text`, el mismo componente del catálogo.

type Props = Record<string, unknown>;
type HostContext = Readonly<Record<string, never>>;
type TimeoutHandle = ReturnType<typeof setTimeout>;

const HOST_CONTEXT: HostContext = {};
const TEXT_NODE_TYPE = 'text';
const TEXT_NODE_PROP = 'content';

let currentUpdatePriority: number = NoEventPriority;

const textWire = (text: string): WireNode => ({
  props: { [TEXT_NODE_PROP]: text },
  events: [],
  handlers: new Map()
});

const reconciler = Reconciler<
  string,
  Props,
  TreeContainer,
  LocalNode,
  LocalNode,
  never,
  never,
  never,
  never,
  LocalNode,
  HostContext,
  never,
  TimeoutHandle,
  -1,
  null,
  null,
  null,
  never,
  never,
  never
>({
  supportsMutation: true,
  supportsPersistence: false,
  supportsHydration: false,
  isPrimaryRenderer: true,
  supportsMicrotasks: true,
  scheduleMicrotask: fn => queueMicrotask(fn),
  scheduleTimeout: (fn, delay) => setTimeout(fn, delay),
  cancelTimeout: id => clearTimeout(id),
  noTimeout: -1,

  rendererVersion: reactVersion,
  rendererPackageName: 'olibia-runtime',
  extraDevToolsConfig: null,
  bindToConsole: (methodName, args) => () => {
    const target = console as unknown as Record<string, (...values: unknown[]) => void>;
    target[methodName]?.(...(args as unknown[]));
  },

  getRootHostContext: () => HOST_CONTEXT,
  getChildHostContext: parent => parent,
  getPublicInstance: instance => instance,
  prepareForCommit: () => null,
  // Una confirmación de React, un lote.
  resetAfterCommit: container => container.flush(),
  preparePortalMount: () => undefined,

  createInstance: (type, props, container) =>
    container.createNode(type, wireOf(type, props, message => container.report(message))),
  createTextInstance: (text, container) => container.createNode(TEXT_NODE_TYPE, textWire(text), true),
  appendInitialChild: (parent, child) => parent.container.appendInitial(parent, child),
  finalizeInitialChildren: () => false,
  // El texto hijo de un componente con propiedad de texto no crea nodos.
  shouldSetTextContent: (type, props) => textPropOf(type) !== null && isTextChild(props.children),

  appendChild: (parent, child) => parent.container.attach(parent, child, null),
  appendChildToContainer: (container, child) => container.attach(null, child, null),
  insertBefore: (parent, child, before) => parent.container.attach(parent, child, before),
  insertInContainerBefore: (container, child, before) => container.attach(null, child, before),
  removeChild: (_parent, child) => child.container.detach(child),
  removeChildFromContainer: (container, child) => container.detach(child),
  commitUpdate: (instance, type, _previous, next) =>
    instance.container.update(instance, wireOf(type, next, message => instance.container.report(message))),
  commitTextUpdate: (instance, _previous, next) => instance.container.update(instance, textWire(next)),
  // El texto que pasó a una propiedad se va solo en la actualización siguiente.
  resetTextContent: () => undefined,
  hideInstance: instance => instance.container.hide(instance),
  hideTextInstance: instance => instance.container.hide(instance),
  unhideInstance: instance => instance.container.unhide(instance),
  unhideTextInstance: instance => instance.container.unhide(instance),
  clearContainer: container => container.clear(),
  detachDeletedInstance: () => undefined,

  getInstanceFromNode: () => null,
  beforeActiveInstanceBlur: () => undefined,
  afterActiveInstanceBlur: () => undefined,
  prepareScopeUpdate: () => undefined,
  getInstanceFromScope: () => null,

  setCurrentUpdatePriority: priority => {
    currentUpdatePriority = priority;
  },
  getCurrentUpdatePriority: () => currentUpdatePriority,
  resolveUpdatePriority: () =>
    currentUpdatePriority !== NoEventPriority ? currentUpdatePriority : DefaultEventPriority,
  shouldAttemptEagerTransition: () => false,
  trackSchedulerEvent: () => undefined,
  resolveEventType: () => null,
  resolveEventTimeStamp: () => -1.1,
  requestPostPaintCallback: () => undefined,

  // Ningún nodo retiene una confirmación (no hay imágenes ni hojas de estilo que esperar).
  maySuspendCommit: () => false,
  maySuspendCommitOnUpdate: () => false,
  maySuspendCommitInSyncRender: () => false,
  preloadInstance: () => true,
  startSuspendingCommit: () => null,
  suspendInstance: () => undefined,
  suspendOnActiveViewTransition: () => undefined,
  waitForCommitToBeReady: () => null,
  getSuspendedCommitReason: () => null,

  NotPendingTransition: null,
  HostTransitionContext: createContext<null>(null),
  resetFormInstance: () => undefined
});

export interface RenderRootCallbacks {
  /** Un error que ningún límite de errores atrapó. */
  onUncaughtError: (error: unknown) => void;
}

export interface RenderRoot {
  render(element: ReactNode): void;
  unmount(): void;
}

/** Una raíz de React sobre el árbol de un lugar. Pinta de inmediato, sin esperar al planificador. */
export const createRenderRoot = (container: TreeContainer, callbacks: RenderRootCallbacks): RenderRoot => {
  const root = reconciler.createContainer(
    container,
    ConcurrentRoot,
    null,
    false,
    null,
    `olibia-${container.rootId}`,
    error => callbacks.onUncaughtError(error),
    // Lo atrapó un límite de errores: el límite decide qué hacer.
    () => undefined,
    () => undefined,
    () => undefined,
    null
  );
  const render = (element: ReactNode): void => {
    reconciler.updateContainerSync(element, root, null, null);
    reconciler.flushSyncWork();
  };
  return { render, unmount: () => render(null) };
};

/**
 * Corre la función de un evento como lo haría un clic: lo que cambie del
 * estado se pinta en cuanto la función devuelve, sin esperar al planificador.
 */
export const runDiscrete = <T>(fn: () => T): T => {
  const previous = currentUpdatePriority;
  currentUpdatePriority = DiscreteEventPriority;
  try {
    return fn();
  } finally {
    currentUpdatePriority = previous;
    reconciler.flushSyncWork();
  }
};

/** La versión de React que trae este runtime. */
export const REACT_VERSION = reactVersion;
