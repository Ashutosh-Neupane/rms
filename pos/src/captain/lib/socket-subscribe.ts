import type { Socket } from 'socket.io-client';
import { getRealtimeSocket } from '../../lib/realtime';

/**
 * Runs `attach` once the shared realtime socket is ready and returns an
 * idempotent unsubscribe that runs the detach function `attach` returned
 * (safe to call before the socket has connected). Same contract as
 * `subscribeToChannels` in lib/realtime.ts, for listeners that need the raw
 * socket (connect/disconnect, doctype_subscribe + list_update).
 */
export function withSocket(attach: (socket: Socket) => () => void, onFailure?: () => void): () => void {
  let cancelled = false;
  let detach: (() => void) | null = null;
  getRealtimeSocket()
    .then((s) => {
      if (!cancelled) detach = attach(s);
    })
    .catch(() => {
      if (!cancelled) onFailure?.();
    });
  return () => {
    cancelled = true;
    detach?.();
    detach = null;
  };
}
