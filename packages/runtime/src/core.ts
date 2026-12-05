import type { AppEnvironment } from '@olibia-internal/protocol';
import type { Bridge } from './bridge';
import type { OwnerTracker } from './owners';
import type { AppRegistry } from './shared/registry';

/** Lo que el cliente del SDK necesita del runtime donde corre. */
export interface RuntimeCore {
  readonly bridge: Bridge;
  readonly owners: OwnerTracker;
  readonly registry: AppRegistry;
  /** La app corre desde `olibia dev`. */
  readonly dev: boolean;
  environment(): AppEnvironment;
  /** Un aviso para quien programa. Solo se muestra en desarrollo. */
  warn(message: string): void;
}
