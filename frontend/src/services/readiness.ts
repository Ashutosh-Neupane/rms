import { call } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';

export interface ReadyLine {
  id: string;
  group: string;
  title: string;
  status: 'ok' | 'todo' | 'info';
  detail: string;
  to: string | null;
}
export interface Readiness {
  lines: ReadyLine[];
  todo: number;
  done: number;
  total: number;
  ready: boolean;
}

/** What is still missing before a real day (managers only). Shared by Ready to open?, the first-day guide and the Settings banner. */
export async function fetchReadiness(): Promise<Readiness> {
  const r = await call.get<FrappeResponse<Readiness>>('trevo.trevo.api.trevo_readiness.get_readiness');
  return r.message;
}
