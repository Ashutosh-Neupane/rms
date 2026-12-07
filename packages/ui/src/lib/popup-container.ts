/**
 * Where a hand-positioned popup (dropdown, calendar) should be portaled.
 * Inside an open Dialog it has to live in that dialog: Radix makes the rest of
 * the page unclickable and unscrollable while a modal is open.
 */
export function popupContainer(trigger: Element | null): HTMLElement {
  return trigger?.closest<HTMLElement>('[data-dialog-root]') ?? document.body;
}
