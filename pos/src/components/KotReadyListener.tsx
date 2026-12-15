import { useEffect } from 'react';
import { useKotReady } from '../lib/useKotReady';
import { useGuestOrderAlerts } from '../lib/useGuestOrders';
import { startOutboxSync } from '../lib/outbox';

/** Headless mount point for {@link useKotReady} and the offline order outbox. */
const KotReadyListener = () => {
  useKotReady();
  useGuestOrderAlerts();
  useEffect(() => startOutboxSync(), []);
  return null;
};

export default KotReadyListener;
