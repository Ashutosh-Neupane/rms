# Trevo UI/UX audit

**Scope:** Staff login and the public, read-only `/order/menu` page. The signed-in POS, kitchen, setup, stock, staff, reports, and settings screens still need a separate QA pass.

**Safety:** The real local site was used only for viewing. No credentials or business actions were submitted. The audit found that the `/order` page's Frappe context builder calls `frappe.db.commit()` during a GET, so the exact transaction effect was not inspected; no further live navigation or testing was done after finding that.

## Findings

| Priority | Screen / size | Expected | Actual | Evidence and follow-up |
| --- | --- | --- | --- | --- |
| P1 | `/order/menu`, desktop and phone | A guest can see that this QR is for browsing and how to order with staff. | The menu has no cart or add-to-order action, but the guidance was only in the footer, after the dishes. | Confirmed from the page and `PublicMenu`. Added a short instruction below the restaurant header. |
| P1 | `/order/menu`, online navigation | The menu route should load when its page and menu API are reachable. | One visit rendered the menu; a fresh visit showed the PWA's “No connection” fallback while `navigator.onLine` was `true`. A separate read-only HTTP check returned 200 for the route and menu API. The precise browser/service-worker cause is not confirmed. | The route is controlled by the order service worker and `vite.config.ts` configures `offline.html` as its navigation fallback. The fallback wording and zoom behavior were improved; reproduce the intermittent fallback on a throwaway site before changing service-worker behavior. |
| P2 | Menu, 320–360 px | Search and food filters should remain comfortable and dish details should use the shared accessible dialog. | Search and three food filters shared one row; rows without photos still reserved an empty side column. Dish details used a hand-built `div` dialog. | Confirmed in `MenuBrowser.tsx`. The filter row now stacks on phones, image placeholders are consistent, empty columns are removed when not needed, and dish details use `@trevo/ui`'s dialog. |
| P2 | Login, phone through desktop | Login should use Trevo's Whitelabel visual identity and remain easy to use on small screens. | The earlier page had a mint background and a small, off-center Frappe card; login inputs rendered only 28px tall because Frappe's more-specific rules overrode the original style. | The layout now follows Whitelabel's split emerald/white composition above 900px, hides the brand panel on smaller screens, uses a centered borderless form, and overrides Frappe's input rules to provide 46px fields and 16px text on phones. Frappe authentication, reset, and email-link behavior remain unchanged. |
| P2 | Offline fallback, phone | The message should explain the problem without implying that the public menu itself accepts orders; zoom must remain available. | The fallback said “ordering system” and disabled pinch zoom; it also loaded a Google font and used a blue theme unlike Trevo. | Confirmed in `self-order/public/offline.html`. Copy, theme, viewport, focus state, and local font fallback were updated. |

## Visual evidence

Screenshots were captured in the audit chat for the desktop login, phone login, `/order/menu` fallback, and the updated menu at 360 px and 1366 px. They are not stored as image files in the repository. The initial successful menu render was also read at 360 px through the browser accessibility snapshot; only menu content and filters appeared, with no order controls.

## Validation after changes

- Self-order production build passed. Its main JavaScript bundle is 1,355.94 kB, below the 2 MiB limit.
- `npx eslint src/menu` passed.
- A local-only Vite preview used a temporary menu fixture for layout checks; no mock was applied to the real site. At 360 px and 1366 px, document width matched viewport width. The dish dialog opened and closed with Escape.
- The standalone offline page was checked at 360 px and 1366 px; document width matched viewport width and pinch zoom remains enabled.
- The self-order TypeScript build reports only the already-known `TS2554` errors in the landscape kiosk, portrait kiosk, and tablet layouts. No type errors were reported in the changed menu files.
- The QA login page was rendered without entering credentials. At 320×568, 360×800, 390×844, 768×1024, 900×768, 901×768, 1024×768, 1366×900, and 1920×1080, there was no horizontal overflow. The desktop split begins at 901px, the form stays centered in the right pane, and fields measure 46px high. Short phone screens scroll vertically so the full form remains reachable.
- The already-open local menu fixture was checked at 320, 360, 390, 480, 768, 1024, 1366, and 1920 px wide. No horizontal overflow was measured. This was not a fresh page load because the local preview server had already stopped.
- Compared the login composition with the installed bench source for Trevo Whitelabel. The requested `npx skills add https://github.com/pbakaus/impeccable --skill impeccable` command was attempted, but its clone failed on a `core.fsmonitor` safety check. The Impeccable guidance was read from its public Apache-2.0 source and applied manually; its bundled detector/launcher was not run or installed.

## Not tested

- Login submission, password reset, and email-link sign-in.
- Any operation that saves, pays, cancels, deletes, or closes a POS session.
- The service-worker fallback on a throwaway site or a real offline device.
- Signed-in review of setup, POS, kitchen, menu/recipes, stock, staff, settings, and reports. The shared QA pages remained on the login screen and `/pos` returned to login with a 403.

## Design skills reviewed

Installed for future UI work under `.agents/skills/`:

- [frontend-design](../.agents/skills/frontend-design/SKILL.md) from [Anthropic's skills repository](https://github.com/anthropics/skills/tree/main/skills/frontend-design), licensed Apache-2.0. It focuses on intentional visual direction, plain-language UI copy, restraint, and critique.
- [ui-ux-pro-max](../.agents/skills/ui-ux-pro-max/SKILL.md) from [Next Level Builder](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/tree/main/.claude/skills/ui-ux-pro-max), licensed MIT. It includes local UX/accessibility guidance and a searchable design reference; its scripts were not run during this task.

The Vercel skill wrapper was not copied because its repository does not declare a license, although the separate [web-interface-guidelines](https://github.com/vercel-labs/web-interface-guidelines) source is MIT. Impeccable was not installed because its setup can download and run a binary.
