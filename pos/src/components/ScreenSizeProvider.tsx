import { useEffect, useState } from 'react';
import ScreenSizeDialog from './ScreenSizeDialog';

interface ScreenSizeProviderProps {
  children: React.ReactNode;
}

/** The waiter app and kitchen screens are built for any size; the tip is for the cashier POS only. */
const isPhoneFriendlyRoute = () => /\/(order|kitchen|mosaic)(\/|$)/.test(window.location.pathname);
const DISMISSED_KEY = 'trevo_small_screen_tip_dismissed';

/**
 * The cashier POS always renders. It used to be replaced (and later redirected)
 * below 1024px, which threw cashiers out of /pos/pos whenever the window was
 * narrowed, split or DevTools opened. Now a small screen only gets a dismissible
 * tip pointing to the waiter app.
 */
const ScreenSizeProvider = ({ children }: ScreenSizeProviderProps) => {
  const [narrow, setNarrow] = useState(false);
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem(DISMISSED_KEY) === '1');

  useEffect(() => {
    const query = window.matchMedia('(max-width: 1023px)');
    const update = () => setNarrow(query.matches && !isPhoneFriendlyRoute());
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  const dismiss = () => {
    sessionStorage.setItem(DISMISSED_KEY, '1');
    setDismissed(true);
  };

  return (
    <>
      {children}
      {narrow && !dismissed && <ScreenSizeDialog onDismiss={dismiss} />}
    </>
  );
};

export default ScreenSizeProvider;
