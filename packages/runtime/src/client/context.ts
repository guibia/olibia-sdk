import { createContext, useContext } from 'react';
import type { AppContext, SurfaceRef } from '@olibia-internal/protocol';
import { OlibiaError } from '../shared/errors';

/** Lo que un componente sabe del lugar donde está montado. */
export interface RootScope {
  rootId: string;
  surface: SurfaceRef;
  context: AppContext;
}

export const RootScopeContext = createContext<RootScope | null>(null);

export const useRootScope = (): RootScope => {
  const scope = useContext(RootScopeContext);
  if (!scope) {
    throw new OlibiaError(
      'invalid',
      'Este hook solo funciona dentro de un lugar de la app: una página, una pestaña, un widget, un diálogo o los ajustes.'
    );
  }
  return scope;
};
