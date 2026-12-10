import { Button } from '@trevo/ui';
import { formatCurrency } from '@trevo/core'
import type { CustomerOrder, MenuItem, OrderingContext } from '../../lib/api'

type CartEntry = { item: MenuItem; qty: number }

interface CartPanelProps {
  context: OrderingContext | null
  order: CustomerOrder | null
  cartItems: CartEntry[]
  cartCount: number
  cartTotal: number
  submitting: boolean
  billRequested: boolean
  payingOnline: boolean
  onIncrement: (item: MenuItem) => void
  onDecrement: (itemCode: string) => void
  onSubmit: () => void
  onRequestBill: () => void
  onPayOnline: () => void
  className?: string
}

/**
 * Persistent order-summary + cart panel shared between TabletLayout and
 * LandscapeKioskLayout. Unlike MobileQRLayout's bottom sheet, this is always
 * visible — no toggle to open/close it.
 */
function CartPanel({
  context,
  order,
  cartItems,
  cartCount,
  cartTotal,
  submitting,
  billRequested,
  payingOnline,
  onIncrement,
  onDecrement,
  onSubmit,
  onRequestBill,
  onPayOnline,
  className,
}: CartPanelProps) {
  return (
    <aside className={className}>
      <div className="flex-1 overflow-y-auto">
        {order && order.items.length > 0 && (
          <section className="mb-4 rounded-lg border p-3">
            <h2 className="mb-2 text-sm font-medium text-muted-foreground">Your order so far</h2>
            <ul className="space-y-1 text-sm">
              {order.items.map((row, idx) => (
                <li key={`${row.item_code}-${idx}`} className="flex justify-between">
                  <span>
                    {row.item_name} × {row.qty}
                  </span>
                  <span>{row.amount}</span>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex justify-between border-t pt-2 text-sm font-semibold">
              <span>Total</span>
              <span>{order.grand_total}</span>
            </div>
          </section>
        )}

        <section>
          <h2 className="mb-2 text-sm font-medium text-muted-foreground">Cart</h2>
          {cartItems.length === 0 ? (
            <p className="text-sm text-muted-foreground">Tap a menu item to add it to your cart.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {cartItems.map((entry) => (
                <li key={entry.item.item} className="flex items-center justify-between gap-2">
                  <span className="flex-1">{entry.item.item_name}</span>
                  <span className="flex items-center gap-2">
                    <Button variant="outline" size="icon" type="button"
                      onClick={() => onDecrement(entry.item.item)}
                      className="rounded-full text-sm leading-none"
                      aria-label={`Remove one ${entry.item.item_name}`}
                    >
                      −
                    </Button>
                    <span className="w-4 text-center">{entry.qty}</span>
                    <Button variant="outline" size="icon" type="button"
                      onClick={() => onIncrement(entry.item)}
                      className="rounded-full text-sm leading-none"
                      aria-label={`Add one more ${entry.item.item_name}`}
                    >
                      +
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="border-t pt-3">
        <div className="mb-3 flex items-center justify-between text-sm font-semibold">
          <span>
            {cartCount} item{cartCount !== 1 ? 's' : ''}
          </span>
          <span className="tabular-nums">{formatCurrency(cartTotal)}</span>
        </div>
        <Button size="lg" type="button"
          onClick={onSubmit}
          disabled={submitting || cartCount === 0}
          className="w-full"
        >
          {submitting ? 'Placing order…' : 'Place Order'}
        </Button>
        {context?.capabilities.customer_payment_enabled && order && !order.billed && (
          <Button type="button"
            className="mt-2 w-full"
            disabled={payingOnline}
            onClick={onPayOnline}
          >
            {payingOnline ? 'Starting payment…' : 'Pay Online'}
          </Button>
        )}
        {context?.capabilities.request_bill_enabled && order && !order.billed && (
          <Button variant="outline" type="button"
            className="mt-2 w-full"
            disabled={billRequested}
            onClick={onRequestBill}
          >
            {billRequested ? 'Bill requested — staff notified' : 'Request Bill'}
          </Button>
        )}
      </div>
    </aside>
  )
}

export default CartPanel
