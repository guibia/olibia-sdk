// Topes que comparten la app y el anfitrión. El anfitrión los hace cumplir:
// todo lo que llega de una app es dato, nunca instrucción de confianza.

export const LIMITS = {
  /** Largo máximo del `id` de un pedido. */
  requestIdLength: 64,
  /** Cambios del árbol en un solo lote. */
  opsPerCommit: 5000,
  /** Nodos vivos en una raíz. */
  nodesPerRoot: 1500,
  /** Hijos directos de un nodo. */
  childrenPerNode: 500,
  /** Profundidad máxima del árbol. */
  treeDepth: 32,
  /** Largo de un texto dentro de una propiedad. */
  stringLength: 20_000,
  /** Profundidad de un valor JSON (propiedades, cargas). */
  valueDepth: 12,
  /** Elementos de una lista o claves de un objeto dentro de un valor. */
  valueEntries: 2000,
  /** Filas literales de una tabla, una lista o una gráfica. */
  literalRows: 500,
  /** Raíces abiertas a la vez en un marco. */
  rootsPerSandbox: 16,
  /** Diálogos apilados. */
  stackedDialogs: 4,
  /** Pedidos de la app sin responder. */
  pendingRequests: 64,
  /** Lo que tarda en vencer un pedido de datos, en milisegundos. */
  requestTimeoutMs: 30_000,
  /** Tamaño del código del cliente dentro del paquete, en bytes. */
  clientBundleBytes: 2 * 1024 * 1024,
  /** Tamaño del archivo `.olibia`, en bytes. */
  packageBytes: 3 * 1024 * 1024,
  /** Tamaño de `manifest.json`, en bytes. */
  manifestBytes: 64 * 1024
} as const;

export type Limits = typeof LIMITS;
