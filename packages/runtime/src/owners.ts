import type { Owner } from '@olibia-internal/protocol';
import { OlibiaError } from './shared/errors';

// ── Quién abre un diálogo o una confirmación ────────────────────────────────
//
// `showDialog`, `confirm` y `alert` son funciones sueltas: no reciben el lugar
// desde donde se llaman, pero Olibia necesita saberlo para cerrarlos si ese
// lugar se cierra. Mientras corre la función de un evento o de una acción, el
// dueño se conoce con certeza. Después de un `await` ya no: ahí se toma la
// acción que sigue en curso o, si no hay, el último lugar que se tocó.

export class OwnerTracker {
  private current: Owner | null = null;
  private readonly invocations: string[] = [];
  private readonly roots: string[] = [];

  /** Corre `fn` con un dueño conocido. */
  run<T>(owner: Owner, fn: () => T): T {
    const previous = this.current;
    this.current = owner;
    try {
      return fn();
    } finally {
      this.current = previous;
    }
  }

  startInvocation(invocation: string): void {
    this.invocations.push(invocation);
  }

  endInvocation(invocation: string): void {
    const at = this.invocations.lastIndexOf(invocation);
    if (at !== -1) this.invocations.splice(at, 1);
  }

  /** Un lugar se abrió o recibió un evento: pasa a ser el más reciente. */
  touchRoot(root: string): void {
    this.forgetRoot(root);
    this.roots.push(root);
  }

  forgetRoot(root: string): void {
    const at = this.roots.indexOf(root);
    if (at !== -1) this.roots.splice(at, 1);
  }

  /** El dueño de lo que se abra ahora. */
  owner(): Owner {
    if (this.current) return this.current;
    const invocation = this.invocations[this.invocations.length - 1];
    if (invocation !== undefined) return { invocation };
    const root = this.roots[this.roots.length - 1];
    if (root !== undefined) return { root };
    throw new OlibiaError(
      'invalid',
      'No hay ningún lugar de la app abierto: los diálogos se abren desde una acción, una página, una pestaña o un widget.'
    );
  }
}
