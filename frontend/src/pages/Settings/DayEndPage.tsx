import React, { useEffect, useState } from 'react';
import { call, parseFrappeError } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import { Card, Select, SelectItem, SkeletonCard, Switch, showToast } from '@trevo/ui';
import { stockService } from '../../services/stock';
import { SettingsHeader } from './SettingsHome';

const API = 'trevo.trevo.api.trevo_business_day';
const HOURS = [0, 1, 2, 3, 4, 5, 6];
const MAX_AM_HOUR = 6;
const label = (hour: number) => {
  if (hour === 0) return '12 midnight';
  return hour <= MAX_AM_HOUR ? `${hour}:00 am` : `${hour}:00`;
};

interface BranchDay {
  branch: string;
  hour: number;
}

export const DayEndPage: React.FC = () => {
  const [rows, setRows] = useState<BranchDay[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [check, setCheck] = useState<boolean | null>(null);

  useEffect(() => {
    call
      .get<FrappeResponse<BranchDay[]>>(`${API}.get_day_end_settings`)
      .then((r) => setRows(r.message))
      .catch((e: unknown) => {
        setRows([]);
        showToast.error(parseFrappeError(e));
      });
  }, []);

  useEffect(() => {
    stockService.dayEndCheck().then(setCheck).catch(() => setCheck(null));
  }, []);

  async function toggleCheck(on: boolean) {
    try {
      setCheck(await stockService.setDayEndCheck(on));
    } catch (e) {
      showToast.error(parseFrappeError(e));
    }
  }

  async function save(branch: string, hour: number) {
    setSaving(true);
    try {
      const r = await call.post<FrappeResponse<BranchDay[]>>(`${API}.set_day_end_hour`, { branch, hour });
      setRows(r.message);
      showToast.success('Saved');
    } catch (e) {
      showToast.error(parseFrappeError(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <SettingsHeader title="Day end" subtitle="When one business day finishes and the next one starts." />
      {rows === null ? (
        <SkeletonCard />
      ) : (
        rows.map((row) => (
          <Card key={row.branch} className="space-y-3 p-5">
            <label htmlFor={`day-end-${row.branch}`} className="block font-semibold text-gray-900">
              {rows.length > 1 ? `${row.branch}: day ends at` : 'The day ends at'}
            </label>
            <Select
              id={`day-end-${row.branch}`}
              value={String(row.hour)}
              onValueChange={(value) => void save(row.branch, Number(value))}
              disabled={saving}
              className="sm:max-w-xs"
            >
              {HOURS.map((hour) => (
                <SelectItem key={hour} value={String(hour)}>
                  {label(hour)}
                </SelectItem>
              ))}
              {!HOURS.includes(row.hour) && <SelectItem value={String(row.hour)}>{label(row.hour)}</SelectItem>}
            </Select>
            <p className="text-sm text-gray-500">
              {row.hour === 0
                ? 'The session must be closed before taking orders after midnight.'
                : `Orders until ${label(row.hour)} stay in the same session and count for the evening before.`}
            </p>
          </Card>
        ))
      )}
      {check !== null && (
        <Card className="flex items-start justify-between gap-4 p-5">
          <div>
            <label htmlFor="day-end-check" className="block font-semibold text-gray-900">Count the stock at day end</label>
            <p className="mt-1 text-sm text-gray-500">
              At closing, someone counts the shelf. Trevo compares it with what should be there and shows what went missing or was wasted.
              It starts switched on for the Hotel strict level in Kitchen to table, and off for a cafe or restaurant. You can change it here at any time.
            </p>
          </div>
          <Switch id="day-end-check" checked={check} onCheckedChange={(v) => void toggleCheck(v)} aria-label="Count the stock at day end" />
        </Card>
      )}
    </div>
  );
};

export default DayEndPage;
