import { useEffect, useState } from 'react';
import { call } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';

export interface ReportAccess {
  sales: boolean;
  financial: boolean;
}

let cached: Promise<ReportAccess> | null = null;

/** Which report kinds the signed-in user may open (the server enforces the same rule). */
export function useReportAccess(): ReportAccess | null {
  const [access, setAccess] = useState<ReportAccess | null>(null);
  useEffect(() => {
    cached ??= call
      .get<FrappeResponse<ReportAccess>>('trevo.trevo.api.trevo_access.get_my_report_access')
      .then((r) => r.message)
      .catch(() => {
        cached = null;
        return { sales: false, financial: false };
      });
    let live = true;
    cached.then((a) => live && setAccess(a));
    return () => {
      live = false;
    };
  }, []);
  return access;
}
