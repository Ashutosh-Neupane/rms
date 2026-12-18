import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Lock, Pin, PinOff, Search } from 'lucide-react';
import { Button, EmptyState, Input, PageHeader, Skeleton, cn } from '@trevo/ui';
import { groupReports, reportsFor, type ReportEntry } from './reportsRegistry';
import { useReportAccess } from '../../store/useReportAccess';

const PIN_KEY = 'trevo_pinned_reports';

const focusRing = 'focus-visible:outline-none focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-primary/15';

function readPins(fallback: string[]): string[] {
  try {
    const raw = localStorage.getItem(PIN_KEY);
    return raw ? (JSON.parse(raw) as string[]) : fallback;
  } catch {
    return fallback;
  }
}

function ReportCard({ report, pinned, onPin, large }: { report: ReportEntry; pinned: boolean; onPin: () => void; large?: boolean }) {
  const Icon = report.icon;
  return (
    <div className="group relative">
      <Link
        to={`/reports/${report.path}`}
        className={cn(
          'flex cursor-pointer gap-3 rounded-xl border border-border bg-card shadow-xs transition-[border-color,box-shadow,transform] duration-150 ease-out hover:border-primary-200 hover:shadow-md active:scale-[0.99]',
          large ? 'items-center p-3.5 sm:flex-col sm:items-stretch sm:p-5' : 'items-center p-3.5',
          focusRing
        )}
      >
        <span
          className={cn(
            'inline-flex shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700 transition-colors duration-150 group-hover:bg-primary group-hover:text-white',
            large ? 'h-10 w-10 sm:h-11 sm:w-11' : 'h-9 w-9'
          )}
        >
          <Icon className={large ? 'h-5 w-5' : 'h-4 w-4'} />
        </span>
        <div className="min-w-0 flex-1 pe-8">
          <p className={cn('text-foreground', large ? 'text-heading' : 'text-body font-medium')}>{report.label}</p>
          {report.hint && <p className={cn('text-muted-foreground', large ? 'mt-0.5 text-body' : 'truncate text-caption')}>{report.hint}</p>}
        </div>
        {large && (
          <span className="hidden items-center gap-1 text-caption font-semibold text-primary-700 sm:inline-flex">
            Open report <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        )}
      </Link>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={onPin}
        aria-label={pinned ? `Unpin ${report.label}` : `Pin ${report.label}`}
        aria-pressed={pinned}
        className={cn(
          'absolute end-0 top-0 focus-visible:opacity-100',
          pinned ? 'text-primary-700' : 'text-gray-400 opacity-0 group-hover:opacity-100 [@media(pointer:coarse)]:opacity-100'
        )}
      >
        {pinned ? <Pin className="h-4 w-4 fill-current" /> : <PinOff className="h-4 w-4" />}
      </Button>
    </div>
  );
}

/** Reports landing page: pinned favourites on top, then every report grouped (Sales, Menu, Finance, IRD). */
export function ReportsHome() {
  const access = useReportAccess();
  const all = useMemo(() => reportsFor(access), [access]);
  const [pins, setPins] = useState<string[] | null>(null);
  const [query, setQuery] = useState('');

  if (!access) {
    return (
      <div className="mx-auto max-w-[1600px] space-y-4">
        <Skeleton className="h-8 w-40" />
        <div className="grid gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-40 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  const pinnedIds = pins ?? readPins(all.filter((r) => r.featured).map((r) => r.id));
  const pinnedIdSet = new Set(pinnedIds);
  const toggle = (id: string) => {
    const next = pinnedIds.includes(id) ? pinnedIds.filter((p) => p !== id) : [...pinnedIds, id];
    localStorage.setItem(PIN_KEY, JSON.stringify(next));
    setPins(next);
  };

  const q = query.trim().toLowerCase();
  const filtered = q ? all.filter((r) => `${r.label} ${r.hint ?? ''} ${r.group}`.toLowerCase().includes(q)) : all;
  const pinned = all.filter((r) => pinnedIdSet.has(r.id));
  const groups = Object.entries(groupReports(filtered));

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        title="Reports"
        description="Pin the reports you open every day. Each report opens for today and lets you change the dates."
        actionsClassName="max-sm:w-full"
        actions={
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search reports" aria-label="Search reports" className="ps-9" />
          </div>
        }
      />

      {all.length === 0 && (
        <EmptyState icon={<Lock />} title="No reports available" text="Ask the owner to turn on report access in Settings, Report access." />
      )}

      {!q && pinned.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 flex items-center gap-1.5 text-caption font-semibold uppercase tracking-wider text-muted-foreground">
            <Pin className="h-3.5 w-3.5" /> Pinned
          </h2>
          <div className="enter-list grid gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {pinned.map((r) => (
              <ReportCard key={r.id} report={r} pinned onPin={() => toggle(r.id)} large />
            ))}
          </div>
        </section>
      )}

      <div className="space-y-8">
        {groups.map(([group, reports]) => (
          <section key={group}>
            <h2 className="mb-3 text-caption font-semibold uppercase tracking-wider text-muted-foreground">{group}</h2>
            <div className="enter-list grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {reports.map((r) => (
                <ReportCard key={r.id} report={r} pinned={pinnedIdSet.has(r.id)} onPin={() => toggle(r.id)} />
              ))}
            </div>
          </section>
        ))}
        {q && groups.length === 0 && <p className="enter-fade rounded-xl border border-dashed border-border py-10 text-center text-body text-muted-foreground">No report matches "{query}".</p>}
      </div>
    </div>
  );
}
