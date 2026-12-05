import type { PortLike } from './bridge';

/** Adapta un `MessagePort` (el del navegador o el de Node) a lo que usa el puente. */
export const portOf = (port: MessagePort): PortLike => {
  const like: PortLike = {
    postMessage: message => port.postMessage(message),
    onmessage: null,
    close: () => {
      port.onmessage = null;
      port.close();
    }
  };
  port.onmessage = event => like.onmessage?.({ data: event.data as unknown });
  return like;
};
