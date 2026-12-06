import { useKotReady } from '../lib/useKotReady';

/** Headless mount point for {@link useKotReady}. */
const KotReadyListener = () => {
  useKotReady();
  return null;
};

export default KotReadyListener;
