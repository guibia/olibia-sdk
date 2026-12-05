import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import {
  NO_ROOT,
  PROTOCOL_VERSION,
  type AppContext,
  type AppEnvironment,
  type HostRequestPayloads
} from '@olibia-internal/protocol';
import { Bridge, type PortLike } from './bridge';
import { createClient } from './client';
import { CATALOG_HASH } from './client/catalog.generated';
import { DataCache } from './client/data';
import { SettingsStore } from './client/settings';
import { DialogStore } from './client/ui';
import type { RuntimeCore } from './core';
import type { OlibiaSdkGlobal } from './global';
import { OwnerTracker } from './owners';
import { Roots } from './roots';
import { createShared } from './shared';
import { OlibiaError } from './shared/errors';
import { isActionExtension, type ExtensionDefinition } from './shared/extensions';
import { AppRegistry } from './shared/registry';
import { REACT_VERSION } from './tree/renderer';
import { RUNTIME_VERSION } from './version';

// ── El runtime de una app ───────────────────────────────────────────────────
//
// Une el puente, las raíces y el cliente del SDK. Un runtime corre una
// versión de una app, con todos sus lugares adentro.

/** Cambios que una raíz oculta guarda antes de pasar a una foto al volver. */
export const DEFAULT_HIDDEN_BUFFER_OPS = 1000;

export interface RuntimeOptions {
  environment: AppEnvironment;
  dev: boolean;
  /** Cuánto espera una respuesta de Olibia, en milisegundos. */
  requestTimeoutMs?: number;
  hiddenBufferOps?: number;
  /** Se llama cuando Olibia pide cerrar el runtime. */
  onDispose?: () => void;
}

export interface Runtime {
  readonly sdk: OlibiaSdkGlobal;
  readonly registry: AppRegistry;
  /** Avisa a Olibia que el código cargó y qué lugares registró. */
  ready(): void;
  /** Avisa que el código de la app no se pudo cargar. */
  loadError(message: string): void;
  /** Manda una línea de la consola de la app a la de Olibia. Solo en desarrollo. */
  log(level: 'info' | 'warn' | 'error', message: string): void;
  dispose(): void;
}

/** Lo que recibe el `onTrigger` de cada tipo de acción, sacado del contexto. */
const triggerOf = (extension: ExtensionDefinition, context: AppContext): unknown => {
  switch (extension.type) {
    case 'record-action': {
      if (!context.record) throw new OlibiaError('invalid', 'La acción corrió sin un registro.');
      return { recordId: context.record.recordId, object: context.record.object, context };
    }
    case 'bulk-record-action': {
      if (!context.selection) throw new OlibiaError('invalid', 'La acción corrió sin una selección.');
      return { recordIds: [...context.selection.recordIds], object: context.selection.object, context };
    }
    case 'object-action': {
      const object = context.object ?? context.record?.object ?? context.selection?.object;
      if (!object) throw new OlibiaError('invalid', 'La acción corrió sin un objeto.');
      return { object, context };
    }
    default:
      return { context };
  }
};

export const createRuntime = (port: PortLike, options: RuntimeOptions): Runtime => {
  let environment = options.environment;
  let disposed = false;

  const registry = new AppRegistry();
  const owners = new OwnerTracker();
  const dialogs = new DialogStore();

  const warn = (message: string): void => {
    // Los avisos son para quien programa: en una app subida no hacen ruido.
    if (options.dev) console.warn(`[olibia] ${message}`);
  };

  const invoke = async ({ invocation, extension: id, context }: HostRequestPayloads['invoke.start']): Promise<void> => {
    const extension = registry.extension(id);
    if (!extension || !isActionExtension(extension)) throw new OlibiaError('not_found');
    const trigger = triggerOf(extension, { ...context, ...environment });
    const onTrigger = extension.onTrigger as (trigger: unknown) => void | Promise<void>;
    owners.startInvocation(invocation);
    try {
      await owners.run({ invocation }, () => onTrigger(trigger));
    } finally {
      owners.endInvocation(invocation);
    }
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    roots.closeAll();
    dialogs.closeAll();
    cache.clear();
    bridge.dispose();
    options.onDispose?.();
  };

  const bridge: Bridge = new Bridge(port, {
    ...(options.requestTimeoutMs !== undefined ? { requestTimeoutMs: options.requestTimeoutMs } : {}),
    events: {
      'root.open': payload => roots.open(payload),
      'root.context': payload => {
        // El registro pudo cambiar: lo que se leyó de él se vuelve a leer.
        const record = payload.context?.record;
        if (record) {
          cache.invalidate(meta => meta.kind === 'get' && meta.object === record.object && meta.recordId === record.recordId);
        }
        roots.setContext(payload);
      },
      'root.visibility': payload => roots.setVisibility(payload),
      'root.close': payload => roots.close(payload),
      'dialog.closed': payload => dialogs.close(payload.dialog),
      'tree.resync': payload => roots.resync(payload),
      env: payload => {
        environment = { theme: payload.theme, locale: payload.locale };
        roots.setEnvironment(environment);
      },
      ping: payload => bridge.emit('pong', { n: payload.n }),
      dispose: () => dispose()
    },
    requests: {
      'invoke.start': payload => invoke(payload),
      'event.dispatch': payload => roots.dispatch(payload)
    }
  });

  const core: RuntimeCore = {
    bridge,
    owners,
    registry,
    dev: options.dev,
    environment: () => environment,
    warn
  };

  const cache = new DataCache(warn);
  const settings = new SettingsStore(core);

  const roots = new Roots({
    registry,
    dialogs,
    owners,
    sink: {
      commit: (root, seq, ops) => bridge.emit('tree.commit', { root, seq, ops }),
      snapshot: (root, seq, nodes) => bridge.emit('tree.snapshot', { root, seq, nodes })
    },
    onError: (root, message) => bridge.emit('root.error', { root, code: 'render_error', message }),
    hiddenBufferOps: options.hiddenBufferOps ?? DEFAULT_HIDDEN_BUFFER_OPS,
    report: warn
  });

  const sdk: OlibiaSdkGlobal = {
    React,
    jsxRuntime,
    client: createClient(core, { cache, dialogs, settings }),
    shared: createShared(registry)
  };

  return {
    sdk,
    registry,
    ready: () =>
      bridge.emit('ready', {
        protocol: PROTOCOL_VERSION,
        runtime: RUNTIME_VERSION,
        react: REACT_VERSION,
        catalog: registry.catalog ?? CATALOG_HASH,
        surfaces: registry.surfaces()
      }),
    loadError: message => bridge.emit('root.error', { root: NO_ROOT, code: 'load_error', message }),
    log: (level, message) => bridge.emit('log', { level, message }),
    dispose
  };
};
