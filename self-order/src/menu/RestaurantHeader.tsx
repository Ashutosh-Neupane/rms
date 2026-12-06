import type { ReactNode } from 'react'
import { MapPin, Phone } from 'lucide-react'

interface Props {
  name: string
  tagline?: string | null
  logo?: string | null
  address?: { line: string; phone: string | null } | null
  /** Extra line under the name, e.g. "Table MD-01". */
  badge?: ReactNode
  /** Right-hand action, e.g. "Start over". */
  action?: ReactNode
}

/** Trevo-green banner with the restaurant's logo, name and contact line. */
export default function RestaurantHeader({ name, tagline, logo, address, badge, action }: Props) {
  return (
    <header className="relative overflow-hidden rounded-b-3xl bg-gradient-to-br from-primary-800 via-primary-700 to-primary-500 px-5 pb-7 pt-8 text-white shadow-sm">
      <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-white/10" aria-hidden />
      <div className="pointer-events-none absolute -bottom-16 right-16 h-36 w-36 rounded-full bg-white/5" aria-hidden />
      <div className="relative flex items-center gap-4">
        {logo ? (
          <img src={logo} alt="" className="h-16 w-16 rounded-2xl bg-white object-cover shadow-md ring-2 ring-white/40" />
        ) : (
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-2xl font-bold">
            {name.charAt(0)}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-2xl font-bold tracking-tight">{name}</h1>
          {tagline && <p className="text-sm text-white/85">{tagline}</p>}
          {badge && <div className="mt-1">{badge}</div>}
        </div>
        {action}
      </div>
      {address && (address.line || address.phone) && (
        <div className="relative mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-white/90">
          {address.line && (
            <span className="flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" />
              {address.line}
            </span>
          )}
          {address.phone && (
            <a href={`tel:${address.phone}`} className="flex items-center gap-1 underline-offset-2 hover:underline">
              <Phone className="h-3.5 w-3.5" />
              {address.phone}
            </a>
          )}
        </div>
      )}
    </header>
  )
}
