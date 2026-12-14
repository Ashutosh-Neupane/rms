import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@trevo/ui';

interface Props {
  page: number;
  totalPages: number;
  onPage: (page: number) => void;
}

/** "Page 2 of 5" with Prev / Next, under a report table. Shows nothing when there is a single page. */
export const ReportPager: React.FC<Props> = ({ page, totalPages, onPage }) => {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">
        Page {page} of {totalPages}
      </span>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(Math.max(1, page - 1))}>
          <ChevronLeft className="w-4 h-4" /> Prev
        </Button>
        <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
          Next <ChevronRight className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
};
