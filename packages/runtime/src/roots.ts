import { Component, Suspense, createElement, type ReactNode } from 'react';
import type {
  AppContext,
  AppEnvironment,
  HostEventPayloads,
  HostRequestPayloads,
  SurfaceRef
} from '@olibia-internal/protocol';
import { RootScopeContext, type RootScope } from './client/context';
import type { DialogStore } from './client/ui';
import type { OwnerTracker } from './owners';
import { OlibiaError, messageOf } from './shared/errors';
import type { AppRegistry } from './shared/registry';
import { TreeContainer, type TreeSink } from './tree/container';
import { createRenderRoot, runDiscrete, type RenderRoot } from './tree/renderer';

// ── Las raíces: un árbol de React por cada lugar montado ────────────────────
//
// Olibia abre una raíz por cada lugar que muestra (una página, una pestaña,
// un widget, un diálogo, los ajustes), le cuenta quién mira y la cierra
// cuando el lugar se va. Un error al pintar queda en su raíz: las demás siguen.

export interface RootsOptions {
  registry: AppRegistry;
  dialogs: DialogStore;
  owners: OwnerTracker;
  sink: TreeSink;
  /** Avisa a Olibia que una raíz no se pudo pintar. */
  onError: (root: string, message: string) => void;
  /** Cambios que se guardan con la raíz oculta antes de pasar a una foto al volver. */
  hiddenBufferOps: number;
  report: (message: string) => void;
}

interface OpenRoot {
  id: string;
  surface: SurfaceRef;
  context: AppContext;
  container: TreeContainer;
  renderer: RenderRoot;
  /** Lo que se pinta, resuelto una vez al abrir. */
  content: (context: AppContext) => ReactNode;
  failed: boolean;
}

interface BoundaryProps {
  onError: (error: unknown) => void;
  children?: ReactNode;
}

/** El límite de errores de una raíz: avisa y deja la raíz vacía. */
class RootBoundary extends Component<BoundaryProps, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: unknown): void {
    this.props.onError(error);
  }

  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

export class Roots {
  private readonly roots = new Map<string, OpenRoot>();
  private environment: AppEnvironment | null = null;

  constructor(private readonly options: RootsOptions) {}

  /** Abre una raíz. Abrir una que ya está abierta solo actualiza su contexto. */
  open({ root: id, surface, context }: HostEventPayloads['root.open']): void {
    const existing = this.roots.get(id);
    if (existing) {
      this.setContext({ root: id, context });
      return;
    }
    const container = new TreeContainer(id, this.options.sink, {
      hiddenBufferOps: this.options.hiddenBufferOps,
      report: this.options.report
    });
    const root: OpenRoot = {
      id,
      surface,
      context: this.withEnvironment(context),
      container,
      renderer: createRenderRoot(container, { onUncaughtError: error => this.fail(root, error) }),
      content: () => null,
      failed: false
    };
    this.roots.set(id, root);
    this.options.owners.touchRoot(id);
    try {
      root.content = this.contentOf(surface);
    } catch (error) {
      this.fail(root, error);
      return;
    }
    this.render(root);
  }

  setContext({ root: id, context }: HostEventPayloads['root.context']): void {
    const root = this.roots.get(id);
    if (!root) return;
    root.context = this.withEnvironment(context);
    this.render(root);
  }

  setVisibility({ root: id, visible }: HostEventPayloads['root.visibility']): void {
    this.roots.get(id)?.container.setVisible(visible === true);
  }

  resync({ root: id }: HostEventPayloads['tree.resync']): void {
    this.roots.get(id)?.container.resync();
  }

  close({ root: id }: HostEventPayloads['root.close']): void {
    const root = this.roots.get(id);
    if (!root) return;
    this.roots.delete(id);
    this.options.owners.forgetRoot(id);
    // Primero se corta la salida: desmontar no manda nada.
    root.container.close();
    try {
      root.renderer.unmount();
    } catch (error) {
      this.options.report(messageOf(error));
    }
  }

  closeAll(): void {
    for (const id of [...this.roots.keys()]) this.close({ root: id });
  }

  /** El tema o el idioma cambiaron: vale para todas las raíces. */
  setEnvironment(environment: AppEnvironment): void {
    this.environment = environment;
    for (const root of this.roots.values()) {
      root.context = this.withEnvironment(root.context);
      this.render(root);
    }
  }

  /** Corre la función vigente de un evento de un nodo. */
  async dispatch({ root: id, node, name, payload }: HostRequestPayloads['event.dispatch']): Promise<void> {
    const root = this.roots.get(id);
    const handler = root?.container.nodes.get(node)?.handlers.get(name);
    // El nodo ya no está o dejó de escuchar: el evento llegó tarde.
    if (!root || !handler) throw new OlibiaError('not_found');
    this.options.owners.touchRoot(id);
    await runDiscrete(() => this.options.owners.run({ root: id }, () => handler(payload)));
  }

  has(id: string): boolean {
    return this.roots.has(id);
  }

  private withEnvironment(context: AppContext): AppContext {
    return this.environment ? { ...context, ...this.environment } : context;
  }

  private contentOf(surface: SurfaceRef): (context: AppContext) => ReactNode {
    const { registry, dialogs } = this.options;
    switch (surface.kind) {
      case 'page': {
        const page = registry.page(surface.slug);
        if (!page) throw new OlibiaError('not_found', `La app no tiene la página \`${surface.slug}\`.`);
        return () => createElement(page.Page);
      }
      case 'extension': {
        const extension = registry.extension(surface.id);
        if (!extension) throw new OlibiaError('not_found', `La app no tiene la extensión \`${surface.id}\`.`);
        if (extension.type !== 'record-tab' && extension.type !== 'record-widget') {
          throw new OlibiaError('invalid', `La extensión \`${surface.id}\` es una acción: no pinta un lugar.`);
        }
        const Surface = extension.type === 'record-tab' ? extension.Tab : extension.Widget;
        return context => {
          if (!context.record) {
            throw new OlibiaError('invalid', `La extensión \`${surface.id}\` se abrió sin un registro.`);
          }
          return createElement(Surface, { recordId: context.record.recordId, object: context.record.object });
        };
      }
      case 'dialog': {
        const dialog = dialogs.get(surface.dialog);
        if (!dialog) throw new OlibiaError('not_found', 'El diálogo ya se cerró.');
        return () => createElement(dialog.Dialog, { hideDialog: dialog.hide });
      }
      case 'settings': {
        const page = registry.settingsPage;
        if (!page) throw new OlibiaError('not_found', 'La app no tiene página de ajustes.');
        return () => createElement(page.Page);
      }
    }
  }

  private render(root: OpenRoot): void {
    if (root.failed) return;
    const scope: RootScope = { rootId: root.id, surface: root.surface, context: root.context };
    let content: ReactNode;
    try {
      content = root.content(root.context);
    } catch (error) {
      this.fail(root, error);
      return;
    }
    try {
      root.renderer.render(
        createElement(
          RootBoundary,
          { onError: error => this.fail(root, error) },
          createElement(
            RootScopeContext.Provider,
            { value: scope },
            // Mientras un hook de datos espera, la raíz muestra la carga.
            createElement(Suspense, { fallback: createElement('loading', null) }, content)
          )
        )
      );
    } catch (error) {
      this.fail(root, error);
    }
  }

  private fail(root: OpenRoot, error: unknown): void {
    if (root.failed || !this.roots.has(root.id)) return;
    root.failed = true;
    this.options.onError(root.id, messageOf(error));
  }
}
