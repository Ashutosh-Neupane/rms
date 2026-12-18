import { useEffect, useRef, useState } from 'react';

const reduced = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Counts a number up from where it was to `target` (ease-out, ~600ms) so a fresh KPI reads as "just arrived".
 * Reduced motion, or the tab hidden: the final number shows at once.
 */
export function useCountUp(target: number, duration = 600): number {
  const [value, setValue] = useState(() => (reduced() ? target : 0));
  const from = useRef(0);

  useEffect(() => {
    const start = from.current;
    if (start === target || reduced() || document.hidden) {
      from.current = target;
      setValue(target);
      return;
    }
    let frame = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(start + (target - start) * eased);
      if (p < 1) frame = requestAnimationFrame(tick);
      else from.current = target;
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      from.current = target;
    };
  }, [target, duration]);

  return value;
}
