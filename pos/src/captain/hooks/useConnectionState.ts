import { useEffect, useState } from 'react';
import { withSocket } from '../lib/socket-subscribe';

export type ConnectionState = 'online' | 'offline' | 'reconnecting';

/** Browser connectivity plus live-update socket state. */
export function useConnectionState(): ConnectionState {
  const [online, setOnline] = useState(() => navigator.onLine);
  const [socketUp, setSocketUp] = useState(true);

  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  useEffect(
    () =>
      withSocket(
        (s) => {
          const onConnect = () => setSocketUp(true);
          const onDisconnect = () => setSocketUp(false);
          setSocketUp(s.connected);
          s.on('connect', onConnect);
          s.on('disconnect', onDisconnect);
          return () => {
            s.off('connect', onConnect);
            s.off('disconnect', onDisconnect);
          };
        },
        () => setSocketUp(false)
      ),
    []
  );

  if (!online) return 'offline';
  return socketUp ? 'online' : 'reconnecting';
}
