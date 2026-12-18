import { Button } from '@trevo/ui'
import { formatCurrency } from '@trevo/core'
import { BellRing, Clock, XCircle } from 'lucide-react'
import type { PendingOrder } from '../../lib/api'

interface Props {
  pending: PendingOrder
  onCancel: () => void
  onDismiss: () => void
}

/** An order that is not in the kitchen yet: the waiter has to accept it first (or it was turned down / not answered). */
export default function PendingBanner({ pending, onCancel, onDismiss }: Props) {
  if (pending.status === 'Waiting') {
    return (
      <section className="animate-rise mx-4 mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4" role="status" aria-live="polite">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-amber-900">
          <Clock className="h-4 w-4 shrink-0" aria-hidden="true" /> Waiting for your waiter to confirm
        </h2>
        <p className="mt-1 text-sm text-amber-900">
          {pending.summary} · {formatCurrency(pending.amount)}
        </p>
        <p className="mt-1 text-xs text-amber-800">Your order goes to the kitchen as soon as the waiter accepts it. You can keep this page open.</p>
        <Button type="button" variant="outline" size="sm" className="mt-3" onClick={onCancel}>
          Cancel this order
        </Button>
      </section>
    )
  }
  const declined = pending.status === 'Declined'
  return (
    <section className="animate-rise mx-4 mt-4 rounded-2xl border border-red-200 bg-red-50 p-4" role="alert">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-red-900">
        {declined ? <XCircle className="h-4 w-4" /> : <BellRing className="h-4 w-4" />}
        {declined ? 'The waiter could not take this order' : 'Nobody answered in time'}
      </h2>
      <p className="mt-1 text-sm text-red-900">{pending.summary}</p>
      {declined && pending.reason && <p className="mt-1 text-sm text-red-900">Reason: {pending.reason}</p>}
      {!declined && <p className="mt-1 text-sm text-red-900">Please send your order again, or call your waiter.</p>}
      <Button type="button" variant="outline" size="sm" className="mt-3" onClick={onDismiss}>
        OK
      </Button>
    </section>
  )
}
