import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { call, parseFrappeError } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import { Button, Card, SkeletonCard, cn, showToast } from '@trevo/ui';
import { AlertTriangle, CheckCircle2, Info, RefreshCw } from 'lucide-react';
import { SettingsHeader } from './SettingsHome';

const API = 'trevo.trevo.api.trevo_readiness';

interface Line {
  id: string;
  group: string;
  title: string;
  status: 'ok' | 'todo' | 'info';
  detail: string;
  to: string | null;
}
interface Readiness {
  lines: Line[];
  todo: number;
  done: number;
  total: number;
  ready: boolean;
}

const ICON = {
  ok: <CheckCircle2 className="h-5 w-5 text-green-600" aria-label="Done" />,
  todo: <AlertTriangle className="h-5 w-5 text-amber-600" aria-label="To do" />,
  info: <Info className="h-5 w-5 text-gray-400" aria-label="Good to know" />,
};

export const ReadyPage: React.FC = () => {
  const [data, setData] = useState<Readiness | null>(null);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const r = await call.get<FrappeResponse<Readiness>>(`${API}.get_readiness`);
      setData(r.message);
    } catch (e) {
      showToast.error(parseFrappeError(e));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const groups = data ? [...new Set(data.lines.map((l) => l.group))] : [];
  const checkable = data ? data.total - data.lines.filter((l) => l.status === 'info').length : 0;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <SettingsHeader title="Ready to open?" subtitle="Trevo looks at your restaurant and lists what is still missing before a real day." />
      {data === null ? (
        <SkeletonCard />
      ) : (
        <>
          <Card className={cn('flex flex-wrap items-center justify-between gap-4 p-5', data.ready ? 'border-green-300 bg-green-50' : 'border-amber-300 bg-amber-50')}>
            <div className="min-w-0">
              <p className="text-xl font-semibold text-gray-900">
                {data.ready ? 'Ready to open' : data.todo === 1 ? '1 thing to do before you open' : `${data.todo} things to do before you open`}
              </p>
              <p className="text-sm text-gray-700">
                {data.done} of {checkable} checks are done.
              </p>
              <div className="mt-3 h-2 w-64 max-w-full overflow-hidden rounded-full bg-white" role="progressbar" aria-valuemin={0} aria-valuemax={checkable} aria-valuenow={data.done}>
                <div className={cn('h-full', data.ready ? 'bg-green-600' : 'bg-amber-500')} style={{ width: `${checkable ? (data.done / checkable) * 100 : 0}%` }} />
              </div>
            </div>
            <Button type="button" variant="outline" onClick={() => void load()} disabled={busy} className="gap-2">
              <RefreshCw className={cn('h-4 w-4', busy && 'animate-spin')} /> Check again
            </Button>
          </Card>

          {groups.map((group) => (
            <section key={group} className="space-y-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">{group}</h2>
              <Card className="divide-y divide-border p-0">
                {data.lines
                  .filter((l) => l.group === group)
                  .map((l) => (
                    <div key={l.id} className="flex items-start gap-3 px-4 py-3.5">
                      <span className="mt-0.5 shrink-0">{ICON[l.status]}</span>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-gray-900">{l.title}</p>
                        <p className="text-sm text-gray-600">{l.detail}</p>
                      </div>
                      {l.to && l.status !== 'ok' && (
                        <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={() => navigate(l.to as string)}>
                          {l.status === 'todo' ? 'Fix' : 'Open'}
                        </Button>
                      )}
                    </div>
                  ))}
              </Card>
            </section>
          ))}
          <p className="text-sm text-gray-500">
            Real printers, a phone on your shop Wi-Fi and the first full order cannot be checked from here. Do them once with the checklist in the user manual.
          </p>
        </>
      )}
    </div>
  );
};

export default ReadyPage;
