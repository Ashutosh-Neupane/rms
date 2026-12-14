import React, { useCallback, useEffect, useState } from 'react';
import { call, parseFrappeError } from '@trevo/core';
import { Button, Card, SkeletonCard, showToast } from '@trevo/ui';
import { useBranchContext } from '../../context/BranchContext';
import { SettingsHeader } from './SettingsHome';

const API = 'trevo.trevo.api.trevo_sample';

interface Status {
  loaded: boolean;
  dishes: number;
  tables: number;
  will_add: { dishes: number; tables: number; recipes: number };
}
interface Loaded { dishes: number; tables: number; recipes: number; skipped: number; note: string | null }

const get = async <T,>(method: string, args: Record<string, unknown>): Promise<T> =>
  ((await call.get(`${API}.${method}`, args)) as { message: T }).message;
const post = async <T,>(method: string, args: Record<string, unknown>): Promise<T> =>
  ((await call.post(`${API}.${method}`, args)) as { message: T }).message;

export const SamplePage: React.FC = () => {
  const { activeBranchId: branch } = useBranchContext();
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);

  const load = useCallback(async () => {
    try {
      setStatus(await get<Status>('get_status', { branch }));
    } catch (err) {
      showToast.error(parseFrappeError(err, 'Could not check the sample'));
    }
  }, [branch]);

  useEffect(() => {
    void load();
  }, [load]);

  const add = async () => {
    setBusy(true);
    try {
      const r = await post<Loaded>('load_sample', { branch });
      showToast.success(`Added ${r.dishes} dishes, ${r.tables} tables and ${r.recipes} recipes`);
      if (r.note) showToast.error(r.note);
    } catch (err) {
      showToast.error(parseFrappeError(err, 'Could not add the sample'));
    } finally {
      setBusy(false);
      void load();
    }
  };

  const remove = async () => {
    if (!sure) {
      setSure(true);
      return;
    }
    setBusy(true);
    try {
      const r = await post<{ removed: number; hidden: number }>('remove_sample', { branch });
      showToast.success(r.hidden ? `Removed ${r.removed}. ${r.hidden} used in bills were hidden, not deleted.` : `Removed ${r.removed} sample items`);
    } catch (err) {
      showToast.error(parseFrappeError(err, 'Could not remove the sample'));
    } finally {
      setBusy(false);
      setSure(false);
      void load();
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <SettingsHeader title="Sample restaurant" subtitle="A starter Nepali menu so you can try Trevo today. Remove it any time." />
      {!status ? (
        <SkeletonCard />
      ) : (
        <Card className="space-y-4 p-5">
          <ul className="list-disc space-y-1 ps-5 text-body text-foreground">
            <li>{status.will_add.dishes} dishes: momo, meals, noodles, snacks, drinks, desserts</li>
            <li>{status.will_add.tables} tables</li>
            <li>{status.will_add.recipes} recipes with ingredients, so stock and profit can work</li>
          </ul>
          <p className="text-sm text-muted-foreground">
            The prices are only a guess. Change them in Menu. Your own dishes and tables are never changed. Stock starts at zero: buy or count it first.
          </p>
          {status.loaded && (
            <p role="status" className="rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-700">
              Sample is in: {status.dishes} dishes and {status.tables} tables.
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Button onClick={add} disabled={busy}>{busy ? 'Working…' : status.loaded ? 'Add what is missing' : 'Add sample restaurant'}</Button>
            {status.loaded && (
              <Button variant={sure ? 'destructive' : 'outline'} onClick={remove} disabled={busy}>
                {sure ? 'Tap again to remove' : 'Remove sample'}
              </Button>
            )}
          </div>
        </Card>
      )}
    </div>
  );
};
