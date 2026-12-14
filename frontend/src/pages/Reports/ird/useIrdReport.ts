import { useEffect, useMemo, useState } from 'react';
import { parseFrappeError } from '@trevo/core';
import { fetchPeriods, fetchReport, type BillRow, type BillTotals, type IrdPeriods, type IrdResponse, type MaterializedRow, type MaterializedTotals, type VatRow, type VatTotals } from './irdApi';
import { defaultPeriod, resolveRange, type IrdPeriodValue } from './irdPeriod';

export type AnyRow = BillRow | MaterializedRow | VatRow;
export type AnyTotals = BillTotals | MaterializedTotals | VatTotals;

/** The bits of a report definition the loader needs. */
export interface IrdLoadDef {
  method: string;
  wholeYear: boolean;
}

/** Loads the IRD periods, then the chosen report for the selected period and branch. */
export function useIrdReport(def: IrdLoadDef, activeBranchId: string, isMultiBranch: boolean) {
  const [periods, setPeriods] = useState<IrdPeriods | null>(null);
  const [period, setPeriod] = useState<IrdPeriodValue | null>(null);
  const [data, setData] = useState<IrdResponse<AnyRow, AnyTotals> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    fetchPeriods()
      .then((p) => {
        if (!live) return;
        setPeriods(p);
        setPeriod(defaultPeriod(p, def.wholeYear));
      })
      .catch(() => {
        if (live) {
          setOffline(true);
          setLoading(false);
        }
      });
    return () => {
      live = false;
    };
  }, [def.wholeYear]);

  const range = useMemo(() => (periods && period ? resolveRange(periods, period) : null), [periods, period]);
  const branch = isMultiBranch && activeBranchId !== 'all' ? activeBranchId : undefined;

  useEffect(() => {
    if (!range) return;
    let live = true;
    setLoading(true);
    setError(null);
    fetchReport<IrdResponse<AnyRow, AnyTotals>>(def.method, { from_date: range.from, to_date: range.to, branch })
      .then((r) => live && setData(r))
      .catch((e: unknown) => live && setError(parseFrappeError(e, 'Could not load this report.')))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [range, branch, def.method]);

  return { periods, period, setPeriod, data, error, offline, loading, range, branch };
}
