import { Link } from 'react-router-dom';
import { ChevronRight, Lock } from 'lucide-react';
import { Spinner } from '@ury/ui';
import { groupReports, reportsFor } from './reportsRegistry';
import { useReportAccess } from '../../store/useReportAccess';

/** Reports as a grid of cards, grouped, showing only what this user may open. */
export function ReportsHome() {
  const access = useReportAccess();

  if (!access) {
    return (
      <div className="flex justify-center py-20">
        <Spinner />
      </div>
    );
  }

  const groups = Object.entries(groupReports(reportsFor(access)));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-gray-900">Reports</h1>
        <p className="text-sm text-gray-500">Pick a report. Each one opens for today and lets you change the dates.</p>
      </div>

      {groups.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-10 text-center text-sm text-gray-500">
          <Lock className="h-5 w-5" />
          You don't have access to any reports. Ask the owner to turn it on in Settings › Report access.
        </div>
      )}

      {groups.map(([group, reports]) => (
        <section key={group}>
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-gray-500">{group}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {reports.map((r) => {
              const Icon = r.icon;
              return (
                <Link
                  key={r.id}
                  to={`/reports/${r.path}`}
                  className="flex items-center gap-3 rounded-xl border bg-white p-4 transition hover:border-primary-200 hover:shadow-sm active:bg-gray-50 focus-visible:outline-none focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-primary/15"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-gray-900">{r.label}</p>
                    {r.hint && <p className="truncate text-xs text-gray-500">{r.hint}</p>}
                  </div>
                  <ChevronRight className="h-4 w-4 text-gray-400" />
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
