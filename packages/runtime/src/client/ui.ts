import type { ComponentType } from 'react';
import type { ConfirmVariant, Destination, DialogSize, ToastVariant } from '@olibia-internal/protocol';
import type { RuntimeCore } from '../core';
import { isOlibiaError } from '../shared/errors';

// ── Diálogos, avisos y navegación ───────────────────────────────────────────

/** Lo que recibe el componente de un diálogo. */
export interface DialogProps {
  /** Cierra este diálogo. */
  hideDialog: () => void;
}

export interface ShowDialogOptions {
  title: string;
  /** El contenido. En un diálogo, el botón primario va al pie. */
  Dialog: ComponentType<DialogProps>;
  size?: DialogSize;
}

export interface ShowToastOptions {
  title: string;
  text?: string;
  /** Por defecto, `neutral`. */
  variant?: ToastVariant;
}

export interface AlertOptions {
  title: string;
  text?: string;
  okLabel?: string;
}

export interface ConfirmOptions {
  title: string;
  text?: string;
  /** Nombra lo que va a pasar («Eliminar factura»), no «Aceptar». */
  confirmLabel?: string;
  cancelLabel?: string;
  /** `destructive` para lo que no se puede deshacer. */
  confirmVariant?: ConfirmVariant;
}

export interface OpenDialog {
  Dialog: ComponentType<DialogProps>;
  hide: () => void;
}

interface DialogEntry extends OpenDialog {
  settle: () => void;
}

/** Los diálogos que la app abrió y siguen abiertos. */
export class DialogStore {
  private readonly entries = new Map<string, DialogEntry>();
  private next = 1;

  create(Dialog: ComponentType<DialogProps>, hide: (id: string) => void): { id: string; closed: Promise<void> } {
    const id = `d${this.next++}`;
    let settle: () => void = () => undefined;
    const closed = new Promise<void>(resolve => {
      settle = resolve;
    });
    this.entries.set(id, { Dialog, hide: () => hide(id), settle });
    return { id, closed };
  }

  get(id: string): OpenDialog | undefined {
    return this.entries.get(id);
  }

  has(id: string): boolean {
    return this.entries.has(id);
  }

  /** Olibia avisó que se cerró (lo cerró la persona, la app o su dueño). */
  close(id: string): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    this.entries.delete(id);
    entry.settle();
  }

  closeAll(): void {
    for (const id of [...this.entries.keys()]) this.close(id);
  }
}

export const createUi = (core: RuntimeCore, dialogs: DialogStore) => {
  const { bridge, owners } = core;

  const hideDialog = (id: string): void => {
    if (!dialogs.has(id)) return;
    // Si Olibia ya lo cerró, no hay nada que hacer.
    bridge.request('dialog.close', { dialog: id }).catch(() => undefined);
  };

  /** Abre un diálogo. La promesa se cumple cuando se cierra. */
  const showDialog = async (options: ShowDialogOptions): Promise<void> => {
    const owner = owners.owner();
    const { id, closed } = dialogs.create(options.Dialog, hideDialog);
    try {
      await bridge.request('dialog.open', {
        dialog: id,
        owner,
        title: options.title,
        ...(options.size ? { size: options.size } : {})
      });
    } catch (error) {
      dialogs.close(id);
      throw error;
    }
    return closed;
  };

  /** Un aviso breve que se va solo. */
  const showToast = async (options: ShowToastOptions): Promise<void> => {
    await bridge.request('ui.toast', {
      title: options.title,
      ...(options.text ? { text: options.text } : {}),
      ...(options.variant ? { variant: options.variant } : {})
    });
  };

  /** Un mensaje que la persona tiene que cerrar. La promesa se cumple cuando lo cierra. */
  const alert = async (options: AlertOptions): Promise<void> => {
    try {
      await bridge.request('ui.alert', {
        owner: owners.owner(),
        title: options.title,
        ...(options.text ? { text: options.text } : {}),
        ...(options.okLabel ? { okLabel: options.okLabel } : {})
      });
    } catch (error) {
      // Se cerró el lugar que la abrió: ya no hay nada que avisar.
      if (!isOlibiaError(error) || error.code !== 'cancelled') throw error;
    }
  };

  /** Pide confirmación. Devuelve si la persona aceptó. */
  const confirm = async (options: ConfirmOptions): Promise<boolean> => {
    try {
      const response = await bridge.request('ui.confirm', {
        owner: owners.owner(),
        title: options.title,
        ...(options.text ? { text: options.text } : {}),
        ...(options.confirmLabel ? { confirmLabel: options.confirmLabel } : {}),
        ...(options.cancelLabel ? { cancelLabel: options.cancelLabel } : {}),
        ...(options.confirmVariant ? { variant: options.confirmVariant } : {})
      });
      return response.accepted === true;
    } catch (error) {
      if (isOlibiaError(error) && error.code === 'cancelled') return false;
      throw error;
    }
  };

  /** Lleva a la persona a un destino, sin recargar. Un destino que no existe no hace nada. */
  const navigate = async (to: Destination): Promise<void> => {
    try {
      await bridge.request('ui.navigate', { to });
    } catch (error) {
      if (isOlibiaError(error) && error.code === 'not_found') {
        console.warn('navigate: el destino no existe.');
        return;
      }
      throw error;
    }
  };

  return { showDialog, showToast, alert, confirm, navigate };
};
