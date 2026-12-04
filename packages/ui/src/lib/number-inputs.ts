/**
 * Scrolling the page over a focused number box changes its value in most
 * browsers, which silently edited prices. Call once at app start-up.
 */
export function stopNumberInputScroll() {
  document.addEventListener(
    'wheel',
    (e) => {
      const el = document.activeElement;
      if (el instanceof HTMLInputElement && el.type === 'number' && e.target === el) el.blur();
    },
    { passive: true },
  );
}
