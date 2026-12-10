import { useEffect } from 'react';
import { showToast } from '@trevo/ui';
import { subscribeToChannels } from './realtime';
import { pushKotReady, type KotReadyPayload } from './kot-alerts';
import { refreshWaiting } from './kot-delivery';

/** Realtime event published by the backend to the order's waiter (user room). */
export const KOT_READY_EVENT = 'trevo_kot_ready';
/** The server gave up making a kitchen ticket after retrying. */
export const KOT_FAILED_EVENT = 'trevo_kot_failed';

let audioCtx: AudioContext | null = null;

/** Two-note chime via WebAudio (no asset). Silently no-ops if audio is locked. */
export function playChime(): void {
  try {
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    audioCtx ??= new Ctor();
    const ctx = audioCtx;
    if (ctx.state === 'suspended') void ctx.resume();
    [880, 1175].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + i * 0.18;
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.3);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.32);
    });
  } catch {
    // autoplay policy or unsupported: the toast + vibration still fire
  }
}

const describe = (p: KotReadyPayload): string => {
  const where = p.table ? `Table ${p.table}` : p.order_type || 'Order';
  const first = p.items?.[0];
  const more = (p.items?.length ?? 0) > 1 ? ` +${(p.items?.length ?? 1) - 1} more` : '';
  return first ? `${where} ready: ${first.qty} x ${first.item_name}${more}` : `${where} is ready`;
};

/**
 * Listens for `trevo_kot_ready` on the shared frappe socket. Frappe delivers
 * user-targeted events to room `user:<email>` for the authenticated socket, so
 * only the order's waiter receives it. On receipt: toast, short vibration,
 * chime, and the event is pushed to the Alerts list / table "Ready" badge.
 * Mount once, inside the authenticated app shell.
 */
export function useKotReady(): void {
  useEffect(() => {
    void refreshWaiting();
    const timer = window.setInterval(() => void refreshWaiting(), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(
    () =>
      subscribeToChannels<{ table?: string | null; invoice?: string }>([KOT_FAILED_EVENT], (p) => {
        showToast.error(`${p?.table ? `Table ${p.table}` : 'An order'}: the kitchen did NOT get the ticket. Tell the kitchen now.`);
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate([400, 150, 400]);
      }),
    [],
  );

  useEffect(() => {
    return subscribeToChannels<KotReadyPayload>([KOT_READY_EVENT], (payload) => {
      const p = payload ?? {};
      pushKotReady(p);
      void refreshWaiting();
      showToast.success(describe(p));
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate([200, 100, 200]);
      }
      playChime();
    });
  }, []);
}
