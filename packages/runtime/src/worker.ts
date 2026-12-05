import { bootRuntime } from './boot';
import { portOf } from './port';

// La entrada del archivo que corre dentro del Worker. Es una cáscara: espera
// el puerto que le reenvía el arranque del marco y deja todo en manos de
// `bootRuntime`. El marco manda un solo mensaje, con el puerto transferido.

const scope = self as unknown as DedicatedWorkerGlobalScope;

/**
 * Evalúa el código de la app. Viaja como bytes por el puerto y nunca toca el
 * HTML: se envuelve en una URL de blob y se carga con `importScripts`, que
 * lanza si el código tiene un error (y así se puede avisar `load_error`).
 */
const evaluate = (bundle: ArrayBuffer): void => {
  const url = URL.createObjectURL(new Blob([bundle], { type: 'text/javascript' }));
  try {
    scope.importScripts(url);
  } finally {
    URL.revokeObjectURL(url);
  }
};

const onMessage = (event: MessageEvent): void => {
  const port = event.ports[0];
  if (!port) return;
  scope.removeEventListener('message', onMessage);
  bootRuntime(portOf(port), {
    evaluate,
    console,
    onDispose: () => scope.close()
  });
};

scope.addEventListener('message', onMessage);
