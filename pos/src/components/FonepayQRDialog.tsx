import React, { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, Loader2, RefreshCw, X } from 'lucide-react';
import { call, formatCurrency, parseFrappeError } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import { Button, Dialog, DialogContent } from '@trevo/ui';

const API = 'trevo.trevo.api.trevo_fonepay';
const POLL_MS = 3000;

export interface FonepayConfig {
  enabled: number;
  mode_of_payment: string | null;
}

let configPromise: Promise<FonepayConfig> | null = null;

/** Fonepay on/off and its payment mode, fetched once per page load. */
export function getFonepayConfig(): Promise<FonepayConfig> {
  configPromise ??= call
    .get<FrappeResponse<FonepayConfig>>(`${API}.get_config`)
    .then((r) => r.message)
    .catch(() => {
      configPromise = null;
      return { enabled: 0, mode_of_payment: null };
    });
  return configPromise;
}

interface QRInfo {
  prn: string;
  qr_message: string;
  ws_url: string | null;
  amount: number;
  expires_on: string;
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
 * paid. "Paid" only ever comes from check_status, which asks Fonepay; the
 * Fonepay WebSocket is used just to check sooner.
 */
const FonepayQRDialog: React.FC<Props> = ({ invoice, amount, onPaid, onClose }) => {
  const [qr, setQr] = useState<QRInfo | null>(null);
  const [image, setImage] = useState('');
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const checking = useRef(false);
  const finished = useRef(false);

  const start = useCallback(async () => {
    setStatus('loading');
    setError(null);
    setQr(null);
    try {
      const res = await call.post<FrappeResponse<QRInfo>>(`${API}.create_qr`, { invoice, amount });
      const info: QRInfo = res.message;
      setQr(info);
      setImage(await QRCode.toDataURL(info.qr_message, { width: 520, margin: 1 }));
      setStatus('waiting');
    } catch (e) {
      setError(parseFrappeError(e, 'Could not create the Fonepay QR.'));
      setStatus('error');
    }
  }, [invoice, amount]);

  useEffect(() => {
    start();
  }, [start]);

  const check = useCallback(async () => {
    if (!qr || checking.current || finished.current) return;
    checking.current = true;
    try {
      const res = await call.post<FrappeResponse<{ status?: string }>>(`${API}.check_status`, { prn: qr.prn });
      const s = res.message?.status ?? '';
      if (s === 'Paid') {
        finished.current = true;
        setStatus('paid');
        setTimeout(onPaid, 900);
      } else if (s === 'Expired' || s === 'Cancelled') {
        setStatus('expired');
      }
    } catch {
      // Network hiccup: the next poll tries again.
    } finally {
      checking.current = false;
    }
  }, [qr, onPaid]);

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
    const end = new Date(qr.expires_on.replace(' ', 'T')).getTime();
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
              <p className="text-sm text-gray-700">{status === 'expired' ? 'This QR has expired.' : error}</p>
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
