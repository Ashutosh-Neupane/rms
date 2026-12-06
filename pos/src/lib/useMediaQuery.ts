import { useSyncExternalStore } from 'react';

/** Subscribes to a CSS media query; re-renders when it starts or stops matching. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => false
  );
}

/** The POS keeps its fixed side panel from 1024px up; below that it uses the phone/tablet layout. */
export const DESKTOP_QUERY = '(min-width: 1024px)';
export const useIsDesktop = (): boolean => useMediaQuery(DESKTOP_QUERY);
