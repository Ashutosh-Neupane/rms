import type { ReactNode } from 'react'
import { MapPin, Phone, UtensilsCrossed } from 'lucide-react'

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

/** Restaurant identity and contact details for guest-facing menu pages. */
export default function RestaurantHeader({ name, tagline, logo, address, badge, action }: Props) {
  return (
    <header className="overflow-hidden rounded-b-xl bg-primary-800 px-4 pb-5 pt-6 text-white">
      <div className="flex items-center gap-3">
        {logo ? (
          <img src={logo} alt="" className="h-14 w-14 rounded-xl bg-white object-cover" />
        ) : (
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white/10">
            <UtensilsCrossed className="h-6 w-6 text-white/90" aria-hidden="true" />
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
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-white/90">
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
