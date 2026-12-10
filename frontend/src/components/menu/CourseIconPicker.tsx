import { useMemo, useState } from 'react';
import { Search, Sparkles } from 'lucide-react';
import { COURSE_ICONS, COURSE_ICON_NAMES, CourseIcon, courseIconLabel, fuzzyMatchIcon, Input, Button, cn } from '@trevo/ui';

interface Props {
  /** Lucide icon name; '' means "pick for me from the course name". */
  value: string;
  onChange: (icon: string) => void;
  /** Course name, used for the automatic choice. */
  courseName?: string;
}

/** Grid of food icons for a menu course, with search and an automatic option. */
export function CourseIconPicker({ value, onChange, courseName }: Props) {
  const [query, setQuery] = useState('');
  const guessed = fuzzyMatchIcon(courseName);
  const names = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? COURSE_ICON_NAMES.filter((n) => courseIconLabel(n).toLowerCase().includes(q)) : COURSE_ICON_NAMES;
  }, [query]);

  const tile = (selected: boolean) =>
    cn(
      'aspect-square flex-col gap-1 rounded-lg border text-gray-600 hover:border-primary hover:text-primary-700',
      selected ? 'border-primary bg-primary-50 text-primary-800 ring-[3px] ring-primary/10' : 'border-gray-200 bg-white'
    );

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search icons (pizza, drink, cake…)" className="pl-9" aria-label="Search icons" />
      </div>
      <div className="grid max-h-60 grid-cols-6 gap-1.5 overflow-y-auto p-0.5 sm:grid-cols-8" role="radiogroup" aria-label="Course icon">
        {!query && (
          <Button type="button" variant="plain" size="auto" role="radio" aria-checked={!value} title="Automatic" onClick={() => onChange('')} className={tile(!value)}>
            {guessed && COURSE_ICONS[guessed] ? <CourseIcon name={guessed} className="h-5 w-5" /> : <Sparkles className="h-5 w-5" />}
            <span className="text-[10px] leading-none">Auto</span>
          </Button>
        )}
        {names.map((n) => (
          <Button key={n} type="button" variant="plain" size="auto" role="radio" aria-checked={value === n} title={courseIconLabel(n)} aria-label={courseIconLabel(n)} onClick={() => onChange(n)} className={tile(value === n)}>
            <CourseIcon name={n} className="h-5 w-5" />
          </Button>
        ))}
        {names.length === 0 && <p className="col-span-full py-4 text-center text-xs text-gray-500">No icon matches "{query}"</p>}
      </div>
    </div>
  );
}
