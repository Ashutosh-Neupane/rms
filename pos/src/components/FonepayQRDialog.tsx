import React, { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, Loader2, RefreshCw, X } from 'lucide-react';
import { call, formatCurrency, parseFrappeError } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import { Button, Dialog, DialogContent } from '@trevo/ui';

const API = 'trevo.trevo.api.trevo_fonepay';
const POLL_MS = 3000;

interface QRInfo {
  prn: string;
  qr_message: string;
  ws_url: string | null;
  amount: number;
  /** Seconds left. The server counts, so the device clock and time zone do not matter. */
  expires_in: number;
}

/** Fonepay already confirmed this bill's money (for example the guest paid a QR the cashier had closed). */
interface AlreadyPaid {
  already_paid: 1;
}

type Status = 'loading' | 'waiting' | 'paid' | 'expired' | 'error';

interface Props {
  invoice: string;
  amount: number;
  onPaid: () => void;
  onClose: () => void;
}

/**
 * Shows a Fonepay dynamic QR for part or all of a bill and waits for it to be
 * paid. "Paid" only ever comes from the server, which asks Fonepay; the
 * Fonepay WebSocket is used just to check sooner. Closing this screen does not
 * stop the guest paying: the server keeps asking Fonepay about a closed or
 * expired QR, and asks again when a new QR is wanted.
 */
const FonepayQRDialog: React.FC<Props> = ({ invoice, amount, onPaid, onClose }) => {
  const [qr, setQr] = useState<QRInfo | null>(null);
  const [image, setImage] = useState('');
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [offline, setOffline] = useState(false);
  const checking = useRef(false);
  const finished = useRef(false);

  // The parent passes a new onPaid on every render; keeping it in a ref keeps `start` stable
  // (a changing `start` would ask Fonepay for a new QR again and again).
  const onPaidRef = useRef(onPaid);
  useEffect(() => {
    onPaidRef.current = onPaid;
  }, [onPaid]);

  const markPaid = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    setStatus('paid');
    setTimeout(() => onPaidRef.current(), 900);
  }, []);

  const start = useCallback(async () => {
    setStatus('loading');
    setError(null);
    setOffline(false);
    setQr(null);
    try {
      const res = await call.post<FrappeResponse<QRInfo | AlreadyPaid>>(`${API}.create_qr`, { invoice, amount });
      if ('already_paid' in res.message) {
        markPaid();
        return;
      }
      const info: QRInfo = res.message;
      setQr(info);
      setImage(await QRCode.toDataURL(info.qr_message, { width: 520, margin: 1 }));
      setStatus('waiting');
    } catch (e) {
      setError(parseFrappeError(e, 'Could not create the Fonepay QR.'));
      setStatus('error');
    }
  }, [invoice, amount, markPaid]);

  useEffect(() => {
    start();
  }, [start]);

  const check = useCallback(async () => {
    if (!qr || checking.current || finished.current) return;
    checking.current = true;
    try {
      const res = await call.post<FrappeResponse<{ status?: string; unverified?: number }>>(`${API}.check_status`, { prn: qr.prn });
      const s = res.message?.status ?? '';
      setOffline(!!res.message?.unverified);
      if (s === 'Paid') {
        markPaid();
      } else if (s === 'Expired' || s === 'Cancelled' || s === 'Failed') {
        setStatus('expired');
      }
    } catch {
      // Our own server did not answer: say so, the next poll tries again.
      setOffline(true);
    } finally {
      checking.current = false;
    }
  }, [qr, markPaid]);

  // Poll Fonepay through the server while the QR is up.
  useEffect(() => {
    if (status !== 'waiting') return;
    const id = window.setInterval(check, POLL_MS);
    return () => window.clearInterval(id);
  }, [status, check]);

  // Fonepay's socket says when the guest has paid; then check at once.
  useEffect(() => {
    if (status !== 'waiting' || !qr?.ws_url) return;
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(qr.ws_url);
      ws.onmessage = () => check();
    } catch {
      ws = null;
    }
    return () => ws?.close();
  }, [status, qr, check]);

  // Countdown to expiry.
  useEffect(() => {
    if (status !== 'waiting' || !qr) return;
    const end = Date.now() + qr.expires_in * 1000;
    const tick = () => {
      const left = Math.max(0, Math.round((end - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) check();
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [status, qr, check]);

  const close = () => {
    if (qr && status === 'waiting') call.post(`${API}.cancel_qr`, { prn: qr.prn }).catch(() => undefined);
    onClose();
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(1, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent className="w-full max-w-sm bg-white p-0" showCloseButton={false}>
        <div className="flex items-center justify-between border-b px-5 py-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Fonepay</p>
            <p className="text-xl font-bold tabular-nums text-gray-900">{formatCurrency(amount)}</p>
          </div>
          <Button variant="ghost" size="icon" onClick={close} aria-label="Close Fonepay QR">
            <X className="h-5 w-5" />
          </Button>
        </div>

        <div className="flex flex-col items-center px-5 py-6 text-center">
          {status === 'loading' && (
            <div className="flex h-64 flex-col items-center justify-center gap-3 text-sm text-gray-500" role="status">
              <Loader2 className="h-8 w-8 animate-spin text-primary" /> Getting QR from Fonepay…
            </div>
          )}

          {status === 'waiting' && image && (
            <>
              <img src={image} alt="Fonepay QR code" className="h-64 w-64 rounded-xl border p-2" />
              <p className="mt-3 text-sm font-medium text-gray-800">Ask the guest to scan with any bank or wallet app</p>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-gray-500" role="status">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Waiting for payment · expires in {mm}:{ss}
              </p>
              {offline && (
                <p className="mt-2 text-xs font-medium text-amber-700" role="alert">
                  Cannot reach Fonepay right now. Still trying. If the guest has paid, the bill updates as soon as Fonepay answers.
                </p>
              )}
            </>
          )}

          {status === 'paid' && (
            <div className="flex h-64 flex-col items-center justify-center gap-2" role="status">
              <CheckCircle2 className="h-16 w-16 text-primary" />
              <p className="text-lg font-semibold text-gray-900">Payment received</p>
              <p className="text-sm text-gray-500">Settling the bill…</p>
            </div>
          )}

          {(status === 'expired' || status === 'error') && (
            <div className="flex h-64 flex-col items-center justify-center gap-3">
              <p className="text-sm text-gray-700">
                {status === 'expired'
                  ? 'This QR has run out. If the guest paid just now, tap New QR: Trevo asks Fonepay first and will not charge twice.'
                  : error}
              </p>
              <Button onClick={start}>
                <RefreshCw className="mr-2 h-4 w-4" /> New QR
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default FonepayQRDialog;
