import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight, Lock } from 'lucide-react';
import { Button, EmptyState, PageHeader, Skeleton, cn } from '@ury/ui';
import { groupReports, reportsFor, splitFeatured, type ReportEntry } from './reportsRegistry';
import { useReportAccess } from '../../store/useReportAccess';

const focusRing =
  'focus-visible:outline-none focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-primary/15';

function FeaturedCard({ report }: { report: ReportEntry }) {
  const Icon = report.icon;
  return (
    <Link
      to={`/reports/${report.path}`}
      className={cn(
        'group flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-xs transition hover:border-primary-200 hover:shadow-md active:bg-muted/50',
        focusRing
      )}
    >
      <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary-50 text-primary-700 transition-colors group-hover:bg-primary group-hover:text-white">
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-heading text-foreground">{report.label}</p>
        {report.hint && <p className="mt-0.5 text-body text-muted-foreground">{report.hint}</p>}
      </div>
      <span className="inline-flex items-center gap-1 text-caption font-semibold text-primary-700">
        Open report <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

function CompactCard({ report }: { report: ReportEntry }) {
  const Icon = report.icon;
  return (
    <Link
      to={`/reports/${report.path}`}
      className={cn(
        'flex items-center gap-3 rounded-xl border border-border bg-card p-3.5 transition hover:border-primary-200 hover:shadow-sm active:bg-muted/50',
        focusRing
      )}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-body font-medium text-foreground">{report.label}</p>
        {report.hint && <p className="truncate text-caption text-muted-foreground">{report.hint}</p>}
      </div>
      <ChevronRight className="h-4 w-4 text-muted-foreground/60" />
    </Link>
  );
}

/** Reports landing page: the five reports owners open daily, the rest under "More reports". */
export function ReportsHome() {
  const access = useReportAccess();
  const [showMore, setShowMore] = useState(false);

  if (!access) {
    return (
      <div className="mx-auto max-w-[1600px] space-y-4">
        <Skeleton className="h-8 w-40" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-40 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  const { featured, more } = splitFeatured(reportsFor(access));
  const moreGroups = Object.entries(groupReports(more));

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader title="Reports" description="Pick a report. Each one opens for today and lets you change the dates." />

      {featured.length === 0 && more.length === 0 && (
        <EmptyState
          icon={<Lock />}
          title="No reports available"
          text="Ask the owner to turn on report access in Settings, Report access."
        />
      )}

      {featured.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {featured.map((r) => (
            <FeaturedCard key={r.id} report={r} />
          ))}
        </div>
      )}

      {more.length > 0 && (
        <section className="mt-8">
          <Button
            variant="ghost"
            size="sm"
            type="button"
            aria-expanded={showMore}
            onClick={() => setShowMore((v) => !v)}
            className="-ms-3 text-muted-foreground"
          >
            <ChevronDown className={cn('me-1.5 h-4 w-4 transition-transform', showMore && 'rotate-180')} />
            More reports ({more.length})
          </Button>
          {showMore && (
            <div className="mt-3 space-y-6">
              {moreGroups.map(([group, reports]) => (
                <div key={group}>
                  <h2 className="mb-2 text-caption uppercase tracking-wider text-muted-foreground">{group}</h2>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                    {reports.map((r) => (
                      <CompactCard key={r.id} report={r} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
