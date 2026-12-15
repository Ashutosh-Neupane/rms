import { useEffect, useState } from 'react';
import { formatCurrency, parseFrappeError } from '@trevo/core';
import { Button, Card, SkeletonCard, Switch, showToast } from '@trevo/ui';
import { useBranchContext } from '../../context/BranchContext';
import { Field, NumberField } from '../../components/stock/fields';
import { pointsService, type PointsSettings } from '../../services/offers';
import { SettingsHeader } from './SettingsHome';

export function GuestPointsPage() {
  const { activeBranchId: branch } = useBranchContext();
  const [saved, setSaved] = useState<PointsSettings | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [spend, setSpend] = useState('100');
  const [worth, setWorth] = useState('1');
  const [expiry, setExpiry] = useState('365');
  const [saving, setSaving] = useState(false);

  const show = (s: PointsSettings) => {
    setSaved(s);
    setEnabled(s.enabled);
    setSpend(String(s.rupees_per_point));
    setWorth(String(s.point_value));
    setExpiry(String(s.expiry_days));
  };

  useEffect(() => {
    pointsService
      .settings(branch)
      .then(show)
      .catch((err: unknown) => showToast.error(parseFrappeError(err, 'Could not load guest points')));
  }, [branch]);

  const save = async () => {
    setSaving(true);
    try {
      show(
        await pointsService.save(branch, {
          enabled,
          rupees_per_point: Number(spend),
          point_value: Number(worth),
          expiry_days: Number(expiry) || 0,
        }),
      );
      showToast.success(enabled ? 'Guest points are on' : 'Guest points are off');
    } catch (err) {
      showToast.error(parseFrappeError(err, 'Could not save guest points'));
    } finally {
      setSaving(false);
    }
  };

  const spendN = Number(spend);
  const worthN = Number(worth);
  const example = spendN > 0 && worthN > 0 ? Math.floor(1000 / spendN) : 0;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <SettingsHeader
        title="Guest points"
        subtitle="Regular guests collect points on every paid bill and spend them later. Kept as an ERPNext Loyalty Program."
      />
      {saved === null ? (
        <SkeletonCard />
      ) : (
        <Card className="space-y-5 p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <label htmlFor="points-on" className="block font-semibold text-gray-900">Guest points</label>
              <p className="mt-1 text-sm text-gray-500">
                Only guests with a name or phone number collect points, never the walk-in guest.
                {saved.guests > 0 ? ` ${saved.guests} guests have points.` : ''}
              </p>
            </div>
            <Switch id="points-on" checked={enabled} onCheckedChange={setEnabled} aria-label="Guest points" />
          </div>
          {enabled && (
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Spend for 1 point" htmlFor="points-spend">
                <NumberField id="points-spend" value={spend} onChange={setSpend} suffix="Rs" />
              </Field>
              <Field label="1 point is worth" htmlFor="points-worth">
                <NumberField id="points-worth" value={worth} onChange={setWorth} suffix="Rs" />
              </Field>
              <Field label="Points expire after" htmlFor="points-expiry" hint="0: never">
                <NumberField id="points-expiry" value={expiry} onChange={setExpiry} suffix="days" />
              </Field>
            </div>
          )}
          {enabled && example > 0 && (
            <p className="rounded-lg bg-primary-50 p-3 text-sm text-primary-900">
              A bill of {formatCurrency(1000)} gives {example} points, worth {formatCurrency(example * worthN)} on a later bill.
            </p>
          )}
          <div className="flex justify-end">
            <Button type="button" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
          </div>
        </Card>
      )}
    </div>
  );
}

export default GuestPointsPage;
