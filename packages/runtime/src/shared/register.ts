// Este archivo exporta una sola cosa, a propósito: el paquete `olibia` lo
// reexporta entero (`export *`), que es lo que permite completar `Register`
// desde el proyecto de una app con `declare module 'olibia'`.

/**
 * Lo que el CLI sabe del proyecto y escribe en `.olibia/register.d.ts`: los
 * slugs de las páginas y los ids de las pestañas. Con eso, `Destinations`
 * avisa al compilar si un destino no existe.
 *
 * ```ts
 * declare module 'olibia' {
 *   interface Register {
 *     pageSlug: 'resumen' | 'detalle';
 *     recordTabId: 'cobranza';
 *   }
 * }
 * ```
 */
export interface Register {}
