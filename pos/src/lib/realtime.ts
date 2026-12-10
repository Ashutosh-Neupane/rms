import { useEffect, useRef } from 'react';
import { io, type Socket } from 'socket.io-client';

// The socket.io server is namespaced per
// site, so we resolve the site name from the backend before connecting.
let socket: Socket | null = null;
let socketPromise: Promise<Socket> | null = null;
let globalSiteName = '';

async function fetchSiteName(): Promise<string> {
  try {
    const response = await fetch('/api/method/trevo.trevo.api.trevo_kot_display.get_site_name', {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });
    const data = await response.json();
    return data.message?.site_name ?? '';
  } catch (error) {
    console.error('Failed to fetch site name:', error);
    return '';
  }
}

async function createSocket(): Promise<Socket> {
  const site = await fetchSiteName();
  if (!site) {
    throw new Error('Site name is not set. Socket cannot be initialized.');
  }

  const host = window.location.hostname;
  const port = window.location.port;
  const protocol = window.location.protocol;
  const url = port ? `${protocol}//${host}:${port}` : `${protocol}//${host}`;
  const siteUrl = `${url}/${site}`;

  globalSiteName = site;
  const newSocket = io(siteUrl, { withCredentials: true });

  newSocket.on('connect_error', (err) => {
    console.error('Socket connection error:', err);
  });
  newSocket.on('connect', () => {
    console.log('Socket connected:', newSocket.connected);
  });

  return newSocket;
}

/**
 * Lazily creates and returns the singleton realtime socket connection.
 * Subsequent calls return the same in-flight/connected socket instance.
 */
export function getRealtimeSocket(): Promise<Socket> {
  if (socket) {
    return Promise.resolve(socket);
  }
  if (!socketPromise) {
    socketPromise = createSocket()
      .then((s) => {
        socket = s;
        return s;
      })
      .catch((error) => {
        socketPromise = null;
        throw error;
      });
  }
  return socketPromise;
}

export function getGlobalSiteName(): string {
  return globalSiteName;
}

export type KotErrorPayload = Record<string, unknown>;

/**
 * Subscribes `handler` to every named realtime channel on the shared socket.
 * Returns an idempotent unsubscribe function: it is safe to call more than
 * once, and safe to call before the socket has finished connecting (the
 * listeners are then never attached).
 */
export function subscribeToChannels<P = unknown>(
  channels: string[],
  handler: (payload: P) => void,
  onFailure?: (error: unknown) => void,
): () => void {
  let cancelled = false;
  let attached: Socket | null = null;

  getRealtimeSocket()
    .then((s) => {
      if (cancelled) return;
      attached = s;
      channels.forEach((channel) => s.on(channel, handler));
    })
    .catch((error) => {
      if (cancelled) return;
      if (onFailure) onFailure(error);
      else console.error('Failed to subscribe to realtime channels:', error);
    });

  return () => {
    if (cancelled) return;
    cancelled = true;
    const s = attached;
    attached = null;
    channels.forEach((channel) => s?.off(channel, handler));
  };
}

/**
 * Subscribes to the "kot_error_<branch>_<production>" realtime channel
 * (added by backend task B3) for the lifetime of the mounted component.
 *
 * NOTE: this is a distinct channel from "kot_update_...", which carries
 * incompatible payloads and must not be used here.
 */
export function useKotErrorChannel(
  branch: string,
  production: string,
  onError: (payload: KotErrorPayload) => void,
): void {
  useEffect(() => {
    if (!branch || !production) {
      return;
    }
    return subscribeToChannels([`kot_error_${branch}_${production}`], onError);
  }, [branch, production, onError]);
}

/**
 * Subscribes to multiple KOT error channels (one per production unit).
 * Use this when a terminal needs to monitor errors from multiple production units.
 *
 * A single effect attaches/detaches every channel listener on the shared
 * socket, so the number of hook calls stays constant across renders no matter
 * how many production units are passed in (the array is typically empty on the
 * first render and populated once the fetch resolves).
 */
export function useKotErrorChannels(
  branch: string,
  productions: string[],
  onError: (payload: KotErrorPayload) => void,
): void {
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  // Stable primitive dependency: the subscription must not tear down and
  // re-attach just because the caller passed a new array with the same items.
  const productionKey = productions.join(' ');

  useEffect(() => {
    const productionList = productionKey.split(' ').filter(Boolean);
    if (!branch || productionList.length === 0) {
      return;
    }
    return subscribeToChannels(
      productionList.map((production) => `kot_error_${branch}_${production}`),
      (payload: KotErrorPayload) => onErrorRef.current(payload),
    );
  }, [branch, productionKey]);
}
