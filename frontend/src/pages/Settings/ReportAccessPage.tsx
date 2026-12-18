import React, { useEffect, useState } from 'react';
import { call, parseFrappeError } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import { Button, Card, Skeleton, SkeletonCard, showToast } from '@trevo/ui';
import { Switch } from '../../components/ui/switch';
import { SettingsHeader } from './SettingsHome';

const API = 'trevo.trevo.api.trevo_access';

interface Access {
  managers_see_sales: number;
  managers_see_financial: number;
  can_edit: boolean;
}

const ROWS: { key: 'managers_see_sales' | 'managers_see_financial'; title: string; hint: string }[] = [
  { key: 'managers_see_sales', title: 'Sales reports', hint: "Today's sales, bills, items, customers and staff sales" },
  { key: 'managers_see_financial', title: 'Financial reports', hint: 'Daily profit and loss, costs and margins' },
];

export const ReportAccessPage: React.FC = () => {
  const [saved, setSaved] = useState<Access | null>(null);
  const [form, setForm] = useState<Access | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    call
      .get<FrappeResponse<Access>>(`${API}.get_report_access_settings`)
      .then((r) => {
        setSaved(r.message);
        setForm(r.message);
      })
      .catch((e: unknown) => showToast.error(parseFrappeError(e)));
  }, []);

  if (!form || !saved) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Skeleton className="h-8 w-40" />
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  const dirty = form.managers_see_sales !== saved.managers_see_sales || form.managers_see_financial !== saved.managers_see_financial;

  async function save() {
    if (!form) return;
    setSaving(true);
    try {
      const r = await call.post<FrappeResponse<Access>>(`${API}.save_report_access_settings`, {
        managers_see_sales: form.managers_see_sales,
        managers_see_financial: form.managers_see_financial,
      });
      setSaved(r.message);
      setForm(r.message);
      showToast.success('Report access saved');
    } catch (e) {
      showToast.error(parseFrappeError(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <SettingsHeader title="Report access" subtitle="Choose what your managers can see. Owners always see every report; cashiers and waiters never do." />
      <Card className="divide-y p-0">
        <div className="grid grid-cols-[1fr_auto_auto] items-center gap-4 px-5 py-3 text-xs font-medium uppercase tracking-wide text-gray-500">
          <span>Report</span>
          <span className="w-16 text-center">Owner</span>
          <span className="w-16 text-center">Manager</span>
        </div>
        {ROWS.map((row) => (
          <div key={row.key} className="grid grid-cols-[1fr_auto_auto] items-center gap-4 px-5 py-4">
            <div>
              <p className="font-medium text-gray-900">{row.title}</p>
              <p className="text-sm text-gray-500">{row.hint}</p>
            </div>
            <span className="w-16 text-center text-xs font-medium text-primary-700">Always</span>
            <div className="flex w-16 justify-center">
              <Switch
                checked={!!form[row.key]}
                disabled={!saved.can_edit}
                aria-label={`Managers can see ${row.title.toLowerCase()}`}
                onCheckedChange={(v: boolean) => setForm({ ...form, [row.key]: v ? 1 : 0 })}
              />
            </div>
          </div>
        ))}
      </Card>
      {saved.can_edit ? (
        <div className="flex justify-end">
          <Button onClick={save} disabled={!dirty || saving}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      ) : (
        <p className="text-sm text-gray-500">Only the owner can change this.</p>
      )}
    </div>
  );
};

export default ReportAccessPage;
