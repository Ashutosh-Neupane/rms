import { useKotReady } from '../../lib/useKotReady';

/** Headless mount point for {@link useKotReady} (waiter app and cashier POS). */
const KotReadyListener = () => {
  useKotReady();
  return null;
};

export default KotReadyListener;
