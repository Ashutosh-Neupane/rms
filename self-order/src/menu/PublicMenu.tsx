import { useEffect, useState } from 'react'
import { call, parseFrappeError } from '@ury/core'
import MenuBrowser, { type Dish } from './MenuBrowser'
import RestaurantHeader from './RestaurantHeader'

/** Read-only digital menu opened from the restaurant's menu QR (/order/menu?r=…). */

interface PublicMenuData {
  restaurant: string
  tagline: string | null
  logo: string | null
  address: { line: string; phone: string | null } | null
  courses: { name: string; icon: string | null }[]
  items: Dish[]
}

export default function PublicMenu() {
  const [data, setData] = useState<PublicMenuData | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const restaurant = new URLSearchParams(window.location.search).get('r') || undefined
    call
      .get('ury.ury.api.trevo_menu.get_public_menu', restaurant ? { restaurant } : {})
      .then((res: { message: PublicMenuData }) => {
        setData(res.message)
        document.title = `${res.message.restaurant} · Menu`
      })
      .catch((e: unknown) => setError(parseFrappeError(e, 'This menu is not available.')))
  }, [])

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-2 p-8 text-center">
        <p className="text-lg font-semibold">Menu not available</p>
        <p className="text-sm text-muted-foreground">{error}</p>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center" role="status" aria-label="Loading menu">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    )
  }

  return (
    <div className="mx-auto min-h-screen max-w-2xl bg-background pb-16">
      <RestaurantHeader name={data.restaurant} tagline={data.tagline} logo={data.logo} address={data.address} />
      <MenuBrowser dishes={data.items} courses={data.courses.map((c) => c.name)} />
      <footer className="mt-10 px-4 text-center text-[11px] text-muted-foreground">
        Prices may include taxes as applicable · Please order with our staff
        <div className="mt-2 opacity-70">Powered by Trevo Restaurant</div>
      </footer>
    </div>
  )
}
