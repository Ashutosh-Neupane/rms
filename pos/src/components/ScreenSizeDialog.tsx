import { Smartphone, X } from 'lucide-react';
import { Button } from '@ury/ui';

const WAITER_APP_PATH = '/pos/order';

/** Non-blocking tip on narrow screens: the POS stays usable, the waiter app is one tap away. */
const ScreenSizeDialog = ({ onDismiss }: { onDismiss: () => void }) => (
  <div
    role="status"
    className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-lg items-center gap-3 rounded-xl border border-gray-200 bg-white p-3 shadow-lg"
  >
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-50 text-primary-700">
      <Smartphone className="h-5 w-5" />
    </div>
    <p className="min-w-0 flex-1 text-sm text-gray-700">
      Small screen? Taking orders is easier in the waiter app.
    </p>
    <Button size="sm" onClick={() => window.location.assign(WAITER_APP_PATH)}>
      Waiter app
    </Button>
    <Button size="icon" variant="ghost" aria-label="Dismiss" onClick={onDismiss}>
      <X className="h-4 w-4" />
    </Button>
  </div>
);

export default ScreenSizeDialog;
