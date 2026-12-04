import React, { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { call, parseFrappeError } from '@ury/core';
import { Button, Card, Input, Spinner, showToast } from '@ury/ui';
import { Download, ExternalLink, Printer, QrCode, ShoppingBag, Utensils } from 'lucide-react';
import { useBranchContext } from '../../context/BranchContext';
import { Switch } from '../../components/ui/switch';

const API = 'ury.ury.api.trevo_menu';

interface TableQR {
  name: string;
  restaurant_room: string | null;
  no_of_seats: number | null;
  url: string;
}

interface RestaurantQR {
  name: string;
  branch: string;
  logo: string | null;
  tagline: string | null;
  public_menu: number;
  menu_url: string;
  ordering_profile: string | null;
  pickup_url: string | null;
  tables: TableQR[];
}

const QR_OPTIONS = { width: 480, margin: 1, color: { dark: '#064e3b', light: '#ffffff' } };

function useQR(text: string) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let live = true;
    QRCode.toDataURL(text, QR_OPTIONS).then((d) => live && setSrc(d));
    return () => {
      live = false;
    };
  }, [text]);
  return src;
}

function QRImage({ text, className }: { text: string; className?: string }) {
  const src = useQR(text);
  return src ? <img src={src} alt="QR code" className={className} /> : <div className={className} />;
}

function downloadQR(text: string, filename: string) {
  QRCode.toDataURL(text, { ...QR_OPTIONS, width: 1024 }).then((d) => {
    const a = document.createElement('a');
    a.href = d;
    a.download = `${filename}.png`;
    a.click();
  });
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

/** Opens a print-ready sheet of QR cards (A4, 2 per row) in a new tab. */
async function printCards(restaurant: string, cards: { title: string; subtitle: string; url: string }[]) {
  const images = await Promise.all(cards.map((c) => QRCode.toDataURL(c.url, { ...QR_OPTIONS, width: 600 })));
  const body = cards
    .map(
      (c, i) => `<div class="card">
        <div class="brand">${escapeHtml(restaurant)}</div>
        <img src="${images[i]}" alt="">
        <div class="title">${escapeHtml(c.title)}</div>
        <div class="sub">${escapeHtml(c.subtitle)}</div>
      </div>`,
    )
    .join('');
  const win = window.open('', '_blank');
  if (!win) {
    showToast.error('Allow pop-ups to print QR codes');
    return;
  }
  win.document.write(`<!doctype html><html><head><title>${escapeHtml(restaurant)} QR codes</title>
    <style>
      @page { size: A4; margin: 12mm; }
      body { font-family: Inter, system-ui, sans-serif; margin: 0; color: #064e3b; }
      .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10mm; }
      .card { border: 2px solid #059669; border-radius: 16px; padding: 8mm; text-align: center; break-inside: avoid; }
      .brand { font-size: 14px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: #047857; }
      img { width: 62mm; height: 62mm; margin: 4mm auto; display: block; }
      .title { font-size: 22px; font-weight: 700; }
      .sub { font-size: 13px; color: #475569; margin-top: 2mm; }
    </style></head><body><div class="grid">${body}</div>
    <script>window.onload = () => setTimeout(() => window.print(), 200)</script></body></html>`);
  win.document.close();
}

export const QRCodesPage: React.FC = () => {
  const { activeBranchId } = useBranchContext();
  const [data, setData] = useState<RestaurantQR[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await call.get(`${API}.get_qr_setup`, { branch: activeBranchId });
      const rows: RestaurantQR[] = res.message ?? res;
      // The server sends paths; QR codes need full links on this site's address.
      const abs = (path: string) => new URL(path, window.location.origin).toString();
      setData(
        rows.map((r) => ({
          ...r,
          menu_url: abs(r.menu_url),
          pickup_url: r.pickup_url ? abs(r.pickup_url) : null,
          tables: r.tables.map((t) => ({ ...t, url: abs(t.url) })),
        })),
      );
    } catch (e) {
      showToast.error(parseFrappeError(e));
      setData([]);
    }
  }, [activeBranchId]);

  useEffect(() => {
    setData(null);
    load();
  }, [load]);

  async function run(key: string, method: string, args: Record<string, unknown>, done: string) {
    setBusy(key);
    try {
      await call.post(`${API}.${method}`, args);
      showToast.success(done);
      await load();
    } catch (e) {
      showToast.error(parseFrappeError(e));
    } finally {
      setBusy(null);
    }
  }

  if (!data) {
    return (
      <div className="flex justify-center py-20">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-gray-900">QR Codes</h1>
        <p className="text-sm text-gray-500">
          Print a menu QR for the entrance or tables, and an ordering QR for each table.
        </p>
      </div>

      {data.length === 0 && (
        <Card className="p-8 text-center text-sm text-gray-500">No restaurant found for this branch.</Card>
      )}

      {data.map((r) => (
        <RestaurantQRs key={r.name} r={r} busy={busy} run={run} />
      ))}
    </div>
  );
};

function RestaurantQRs({
  r,
  busy,
  run,
}: {
  r: RestaurantQR;
  busy: string | null;
  run: (key: string, method: string, args: Record<string, unknown>, done: string) => Promise<void>;
}) {
  const [tagline, setTagline] = useState(r.tagline ?? '');
  const slug = r.name.replace(/\s+/g, '-').toLowerCase();

  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold text-gray-800">{r.name}</h2>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        {/* Menu QR */}
        <Card className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 font-semibold text-gray-900">
                <Utensils className="h-4 w-4 text-primary-600" /> Digital menu
              </h3>
              <p className="mt-1 text-xs text-gray-500">Guests scan to see dishes, photos and prices. View only.</p>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-gray-600">
              {r.public_menu ? 'On' : 'Off'}
              <Switch
                checked={!!r.public_menu}
                disabled={busy === `pub-${r.name}`}
                onCheckedChange={(v: boolean) =>
                  run(`pub-${r.name}`, 'set_public_menu', { restaurant: r.name, enabled: v ? 1 : 0 }, v ? 'Menu QR turned on' : 'Menu QR turned off')
                }
              />
            </label>
          </div>

          <div className={`mt-4 flex flex-col items-center gap-4 sm:flex-row ${r.public_menu ? '' : 'opacity-40'}`}>
            <QRImage text={r.menu_url} className="h-40 w-40 shrink-0 rounded-xl border p-2" />
            <div className="w-full space-y-2">
              <label className="block text-xs font-medium text-gray-600" htmlFor={`tagline-${slug}`}>
                Tagline on the menu
              </label>
              <div className="flex gap-2">
                <Input
                  id={`tagline-${slug}`}
                  value={tagline}
                  maxLength={140}
                  placeholder="e.g. Fresh momos since 2010"
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTagline(e.target.value)}
                />
                <Button
                  variant="outline"
                  disabled={tagline === (r.tagline ?? '') || busy === `tag-${r.name}`}
                  onClick={() =>
                    run(`tag-${r.name}`, 'set_public_menu', { restaurant: r.name, enabled: r.public_menu, tagline }, 'Tagline saved')
                  }
                >
                  Save
                </Button>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button variant="outline" size="sm" onClick={() => window.open(r.menu_url, '_blank', 'noopener')}>
                  <ExternalLink className="mr-1.5 h-4 w-4" /> Open
                </Button>
                <Button variant="outline" size="sm" onClick={() => downloadQR(r.menu_url, `${slug}-menu-qr`)}>
                  <Download className="mr-1.5 h-4 w-4" /> PNG
                </Button>
                <Button
                  size="sm"
                  onClick={() => printCards(r.name, [{ title: 'Scan for our menu', subtitle: r.tagline || 'Dishes, photos and prices', url: r.menu_url }])}
                >
                  <Printer className="mr-1.5 h-4 w-4" /> Print
                </Button>
              </div>
            </div>
          </div>
        </Card>

        {/* Ordering QRs */}
        <Card className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 font-semibold text-gray-900">
                <QrCode className="h-4 w-4 text-primary-600" /> Table ordering
              </h3>
              <p className="mt-1 text-xs text-gray-500">
                Each table gets its own QR. Guests order from their phone; the order goes to the kitchen and the POS.
              </p>
            </div>
            {r.ordering_profile && r.tables.length > 0 && (
              <Button
                size="sm"
                onClick={() =>
                  printCards(
                    r.name,
                    r.tables.map((t) => ({ title: `Table ${t.name}`, subtitle: 'Scan to see the menu and order', url: t.url })),
                  )
                }
              >
                <Printer className="mr-1.5 h-4 w-4" /> Print all ({r.tables.length})
              </Button>
            )}
          </div>

          {!r.ordering_profile ? (
            <div className="mt-6 rounded-xl border border-dashed p-6 text-center">
              <p className="text-sm text-gray-600">Table ordering is off for this restaurant.</p>
              <Button
                className="mt-3"
                disabled={busy === `ord-${r.name}`}
                onClick={() => run(`ord-${r.name}`, 'enable_table_ordering', { restaurant: r.name }, 'Table ordering turned on')}
              >
                Turn on table ordering
              </Button>
            </div>
          ) : (
            <div className="mt-4 grid max-h-[28rem] grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3 xl:grid-cols-4">
              {r.pickup_url && (
                <QRTile title="Pickup" subtitle="Takeaway counter" url={r.pickup_url} icon={<ShoppingBag className="h-3.5 w-3.5" />} file={`${slug}-pickup-qr`} />
              )}
              {r.tables.map((t) => (
                <QRTile
                  key={t.name}
                  title={t.name}
                  subtitle={[t.restaurant_room, t.no_of_seats ? `${t.no_of_seats} seats` : null].filter(Boolean).join(' · ')}
                  url={t.url}
                  file={`${slug}-table-${t.name}`}
                />
              ))}
              {r.tables.length === 0 && (
                <p className="col-span-full py-6 text-center text-sm text-gray-500">Add tables first to get their QR codes.</p>
              )}
            </div>
          )}
        </Card>
      </div>
    </section>
  );
}

function QRTile({ title, subtitle, url, file, icon }: { title: string; subtitle: string; url: string; file: string; icon?: React.ReactNode }) {
  return (
    <div className="rounded-xl border p-2.5 text-center">
      <QRImage text={url} className="mx-auto aspect-square w-full" />
      <p className="mt-1 flex items-center justify-center gap-1 truncate text-sm font-semibold text-gray-900">
        {icon}
        {title}
      </p>
      <p className="truncate text-[11px] text-gray-500">{subtitle || ' '}</p>
      <button onClick={() => downloadQR(url, file)} className="mt-1 text-xs font-medium text-primary-700 hover:underline">
        Download
      </button>
    </div>
  );
}

export default QRCodesPage;
