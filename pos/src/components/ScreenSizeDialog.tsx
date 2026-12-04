import { useEffect } from 'react';
import { Smartphone } from 'lucide-react';
import { Button } from '@ury/ui';

const WAITER_APP_PATH = '/pos/order';

/**
 * Shown by ScreenSizeProvider when the viewport is under 1024px outside the
 * waiter app. Phones are sent straight to the waiter app; the button is the
 * fallback if the redirect is blocked.
 */
const ScreenSizeDialog = () => {
  const openWaiterApp = () => window.location.assign(WAITER_APP_PATH);

  useEffect(() => {
    window.location.replace(WAITER_APP_PATH);
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="mx-4 w-full max-w-md rounded-lg bg-white p-8 text-center shadow-xl">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-blue-100">
          <Smartphone className="h-8 w-8 text-blue-600" />
        </div>
        <h2 className="mb-2 text-2xl font-bold text-gray-900">Use the waiter app</h2>
        <p className="mb-6 text-gray-600">
          The cashier POS needs a larger screen. On a phone, take orders in the waiter app.
        </p>
        <Button onClick={openWaiterApp} className="h-12 w-full text-base">
          Open waiter app
        </Button>
      </div>
    </div>
  );
};

export default ScreenSizeDialog;
