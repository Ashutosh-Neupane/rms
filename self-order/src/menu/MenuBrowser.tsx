import { Button, Dialog, DialogContent, DialogTitle, Input, SegmentedControl } from '@trevo/ui'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { formatCurrency } from '@trevo/core'
import { CourseIcon, ItemThumb } from '@trevo/ui'
import { Clock, Search, Star, X } from 'lucide-react'

/**
 * The guest menu: search, veg filter, course tabs that follow the scroll,
 * chef's specials and a dish sheet. Used read-only by the menu QR and, with
 * `renderAction`, by QR table ordering to add dishes to the cart.
 */

type FoodType = 'Veg' | 'Non-Veg' | 'Egg' | null

export interface Dish {
  item: string
  name: string
  rate: number
  course: string
  image: string | null
  food_type: FoodType
  prep_time: number | null
  description: string | null
  special: number
  /** Kinds of this dish with their own price (Chicken / Veg / Buff). */
  variants?: { name: string; rate: number; food_type?: FoodType }[] | null
}

const FOOD_COLOURS: Record<string, string> = {
  Veg: 'border-green-600 text-green-600',
  'Non-Veg': 'border-red-600 text-red-600',
  Egg: 'border-amber-500 text-amber-500',
}

function FoodMark({ type }: { type: FoodType }) {
  if (!type) return null
  return (
    <span
      title={type}
      aria-label={type}
      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border-2 ${FOOD_COLOURS[type]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
    </span>
  )
}

/** "Rs 120" or, for a dish with variants, "from Rs 120". */
function Price({ dish, className }: { dish: Dish; className: string }) {
  const rates = dish.variants?.map((v) => v.rate) ?? []
  return (
    <p className={className}>
      {rates.length > 1 && <span className="mr-1 text-sm font-normal text-muted-foreground">from</span>}
      {formatCurrency(rates.length ? Math.min(...rates) : dish.rate)}
    </p>
  )
}

function Thumb({ dish, className, courseIcon }: { dish: Dish; className: string; courseIcon?: string | null }) {
  return (
    <div className={`${className} overflow-hidden`}>
      <ItemThumb src={dish.image} courseName={dish.course} courseIcon={courseIcon} iconClassName="h-8 w-8" />
    </div>
  )
}

type Filter = 'all' | 'veg' | 'nonveg'

interface Props {
  dishes: Dish[]
  /** Course order; courses not listed come last in first-seen order. */
  courses?: string[]
  /** Icon name per course (Trevo Menu Course.icon); missing ones are guessed from the name. */
  courseIcons?: Record<string, string | null | undefined>
  /** Add/quantity control shown on each dish and in the dish sheet. */
  renderAction?: (dish: Dish) => ReactNode
  showImages?: boolean
  showDescriptions?: boolean
}

export default function MenuBrowser({ dishes, courses, courseIcons, renderAction, showImages = true, showDescriptions = true }: Props) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [active, setActive] = useState('')
  const [open, setOpen] = useState<Dish | null>(null)
  const sections = useRef<Record<string, HTMLElement | null>>({})
  const chips = useRef<HTMLDivElement>(null)

  const courseOrder = useMemo(() => {
    const order = [...(courses ?? [])]
    for (const d of dishes) if (!order.includes(d.course)) order.push(d.course)
    return order
  }, [courses, dishes])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return dishes.filter((d) => {
      // A dish counts as veg / non-veg when it or any of its variants is.
      const types = [d.food_type, ...(d.variants ?? []).map((v) => v.food_type)]
      if (filter === 'veg' && !types.includes('Veg')) return false
      if (filter === 'nonveg' && !types.includes('Non-Veg') && !types.includes('Egg')) return false
      return !q || d.name.toLowerCase().includes(q) || (d.description ?? '').toLowerCase().includes(q)
    })
  }, [dishes, query, filter])

  const grouped = useMemo(
    () =>
      courseOrder
        .map((course) => ({ course, items: visible.filter((d) => d.course === course) }))
        .filter((g) => g.items.length),
    [courseOrder, visible],
  )

  const specials = useMemo(() => visible.filter((d) => d.special), [visible])
  const hasFoodTypes = dishes.some((d) => d.food_type || d.variants?.some((v) => v.food_type))

  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        const hit = entries.find((e) => e.isIntersecting)
        if (hit) setActive(hit.target.getAttribute('data-course') || '')
      },
      { rootMargin: '-120px 0px -70% 0px' },
    )
    Object.values(sections.current).forEach((el) => el && obs.observe(el))
    return () => obs.disconnect()
  }, [grouped])

  useEffect(() => {
    if (!active) return
    chips.current
      ?.querySelector(`[data-chip="${CSS.escape(active)}"]`)
      ?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [active])

  function jump(course: string) {
    const el = sections.current[course]
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 112, behavior: 'smooth' })
  }

  const activeCourse = active || grouped[0]?.course

  return (
    <>
      <div className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur-md">
        <div className="flex flex-col gap-2 px-4 pt-3 sm:flex-row sm:items-center">
          <label className="flex min-h-11 w-full items-center gap-2 rounded-xl border bg-white px-3 py-2 shadow-xs transition focus-within:border-primary focus-within:ring-[3px] focus-within:ring-primary/15 sm:flex-1">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search dishes"
              aria-label="Search dishes"
              className="-my-2 h-11 border-0 bg-transparent p-0 text-base shadow-none hover:border-0 focus-visible:border-0 focus-visible:ring-0"
            />
            {query && (
              <Button variant="ghost" size="icon" type="button" onClick={() => setQuery('')} aria-label="Clear search" className="-me-2">
                <X className="h-4 w-4 text-muted-foreground" />
              </Button>
            )}
          </label>
          {hasFoodTypes && (
            <SegmentedControl<Filter>
              aria-label="Food type"
              value={filter}
              onValueChange={setFilter}
              className="w-full sm:w-auto"
              options={[
                { value: 'all', label: 'All' },
                { value: 'veg', label: 'Veg' },
                { value: 'nonveg', label: 'Non-veg' },
              ]}
              itemClassName="min-w-11 flex-1 rounded-lg px-3 text-sm sm:flex-none"
            />
          )}
        </div>
        <div ref={chips} className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-3">
          {grouped.map((g) => (
            <Button size="sm" type="button" variant={activeCourse === g.course ? 'default' : 'outline'}
              key={g.course}
              data-chip={g.course}
              aria-current={activeCourse === g.course ? 'true' : undefined}
              onClick={() => jump(g.course)}
              className="shrink-0 gap-1.5 rounded-full px-4"
            >
              <CourseIcon name={courseIcons?.[g.course]} courseName={g.course} className="h-4 w-4" />
              {g.course}
              <span className="ml-1 tabular-nums opacity-75">{g.items.length}</span>
            </Button>
          ))}
        </div>
      </div>

      {specials.length > 0 && !query && (
        <section className="px-4 pt-5">
          <h2 className="mb-3 flex items-center gap-1.5 font-display text-lg font-semibold">
            <Star className="h-4 w-4 fill-amber-400 text-amber-400" /> Chef's specials
          </h2>
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4">
            {specials.map((d, i) => (
              <div key={d.item} className="animate-rise w-40 shrink-0 overflow-hidden rounded-2xl border bg-card shadow-sm" style={{ '--i': i } as CSSProperties}>
                <Button variant="plain" size="auto" type="button" onClick={() => setOpen(d)} className="w-full flex-col items-stretch justify-start">
                  {showImages && <Thumb dish={d} courseIcon={courseIcons?.[d.course]} className="h-28 w-full" />}
                  <div className="p-2.5 pb-1">
                    <div className="flex items-start gap-1.5">
                      <FoodMark type={d.food_type} />
                      <p className="line-clamp-2 text-sm font-medium leading-tight">{d.name}</p>
                    </div>
                    <Price dish={d} className="mt-1 text-sm font-semibold text-primary" />
                  </div>
                </Button>
                {renderAction && <div className="px-2.5 pb-2.5">{renderAction(d)}</div>}
              </div>
            ))}
          </div>
        </section>
      )}

      {grouped.length === 0 && (
        <div className="animate-rise flex flex-col items-center gap-3 p-10 text-center text-sm text-muted-foreground">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-muted" aria-hidden="true">
            <Search className="h-5 w-5" />
          </span>
          No dishes match your search.
        </div>
      )}

      {grouped.map((g) => (
        <section
          key={g.course}
          data-course={g.course}
          ref={(el) => {
            sections.current[g.course] = el
          }}
          className="scroll-mt-28 px-4 pt-6"
        >
          <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-semibold">
            <CourseIcon name={courseIcons?.[g.course]} courseName={g.course} className="h-5 w-5 text-primary" />
            {g.course}
            <span className="text-sm font-normal text-muted-foreground">{g.items.length}</span>
          </h2>
          <ul className="space-y-3">
            {g.items.map((d, i) => (
              <li
                key={d.item}
                style={{ '--i': i } as CSSProperties}
                className="animate-rise flex gap-3 rounded-2xl border border-gray-200 bg-white p-3 shadow-xs transition-[box-shadow,border-color] duration-150 [@media(hover:hover)]:hover:border-gray-300 [@media(hover:hover)]:hover:shadow-md"
              >
                <Button variant="plain" size="auto" type="button" onClick={() => setOpen(d)} className="min-w-0 flex-1 flex-col items-start justify-start">
                  <div className="flex items-center gap-1.5">
                    <FoodMark type={d.food_type} />
                    {d.special ? <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-label="Chef's special" /> : null}
                  </div>
                  <p className="mt-1 break-words font-medium leading-snug text-gray-900">{d.name}</p>
                  <Price dish={d} className="mt-0.5 text-sm font-semibold text-primary-700" />
                  {d.variants && d.variants.length > 0 && (
                    <p className="mt-0.5 line-clamp-1 text-sm text-muted-foreground">{d.variants.map((v) => v.name).join(' · ')}</p>
                  )}
                  {showDescriptions && d.description && (
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{d.description}</p>
                  )}
                  {d.prep_time && (
                    <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
                      <Clock className="h-3 w-3" /> {d.prep_time} min
                    </p>
                  )}
                </Button>
                {(showImages || renderAction) && (
                  <div className="flex w-28 shrink-0 flex-col items-center self-start">
                    {showImages && (
                      <Button variant="plain" size="auto" type="button" onClick={() => setOpen(d)} className="w-24" aria-label={`About ${d.name}`}>
                        <Thumb dish={d} courseIcon={courseIcons?.[d.course]} className="h-24 w-24 rounded-xl shadow-xs ring-1 ring-black/5" />
                      </Button>
                    )}
                    {renderAction && <div className={showImages ? 'relative -mt-4 w-full px-1' : 'mt-2 w-full'}>{renderAction(d)}</div>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}

      <Dialog open={open !== null} onOpenChange={(isOpen) => !isOpen && setOpen(null)}>
        {open && (
          <DialogContent className="max-h-[92dvh] overflow-y-auto p-0" showCloseButton={false}>
            {showImages && open.image && <img src={open.image} alt="" width={640} height={240} decoding="async" className="h-60 w-full object-cover" />}
            <div className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <FoodMark type={open.food_type} />
                    {open.food_type && <span className="text-sm text-muted-foreground">{open.food_type}</span>}
                  </div>
                  <DialogTitle className="mt-1 font-display text-xl font-semibold">{open.name}</DialogTitle>
                </div>
                <Button variant="secondary" size="icon" type="button" onClick={() => setOpen(null)} aria-label="Close" className="rounded-full">
                  <X className="h-4 w-4" />
                </Button>
              </div>
              {open.variants && open.variants.length > 0 ? (
                <ul className="mt-3 divide-y rounded-xl border">
                  {open.variants.map((v) => (
                    <li key={v.name} className="flex justify-between px-3 py-2 text-sm">
                      <span className="flex items-center gap-2">
                        <FoodMark type={v.food_type ?? null} />
                        {v.name}
                      </span>
                      <span className="font-semibold tabular-nums">{formatCurrency(v.rate)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-lg font-semibold text-primary">{formatCurrency(open.rate)}</p>
              )}
              {showDescriptions && open.description && <p className="mt-2 text-sm text-muted-foreground">{open.description}</p>}
              <div className="mt-3 flex flex-wrap gap-2 text-sm">
                <span className="rounded-full bg-muted px-2.5 py-1">{open.course}</span>
                {open.prep_time && <span className="rounded-full bg-muted px-2.5 py-1">Ready in about {open.prep_time} min</span>}
                {open.special ? <span className="rounded-full bg-amber-100 px-2.5 py-1 text-amber-800">Chef's special</span> : null}
              </div>
              {renderAction && <div className="mt-5">{renderAction(open)}</div>}
            </div>
          </DialogContent>
        )}
      </Dialog>
    </>
  )
}
