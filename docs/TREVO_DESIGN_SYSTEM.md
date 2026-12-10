# Trevo Design System

Why Trevo looked less refined than RestroX, what we studied, and the rules that now apply
to `packages/ui`, `pos/`, `frontend/` and `self-order/`.

## 1. Research

### What was actually seen

| Source | What it was | Quality |
|---|---|---|
| RestroX marketing site, https://restrox.com (HTML + product images under `/_next/static/media/`) | Real product screenshots: orders board (3022x1716), mobile stock list, invite-staff bottom sheet, thermal tax invoice, staff/customer screens | Good. These are marketing renders of the real app, not a live session. |
| RestroX on the App Store, https://apps.apple.com/app/id1611549881 | Text listing only (4.3 stars, 7 ratings, v3.31). No screenshot URLs were extractable. | Text only |
| RestroX on G2, https://www.g2.com/products/restrox-restaurant-software | Listing exists; not fetched | Not seen |
| Square for Restaurants, https://squareup.com/us/en/point-of-sale/restaurants (hero image from images.ctfassets.net) | Tablet POS: coloured category tiles, photo tiles, light chrome, one blue pay button | Good (marketing render) |
| shadcn blocks, https://ui.shadcn.com/blocks and https://ui.shadcn.com/examples/dashboard | Pages are client-rendered; HTTP fetch returns the shell only | Not seen as images. Used from knowledge of the library. |
| Toast POS, https://pos.toasttab.com/products/toast-pos | HTTP 403 to automated fetch | Not seen |
| RestroX YouTube demos | Search found no RestroX-owned demo video (only third-party listing pages such as techjockey). No Play Store listing for "RestroX" was found. | Not seen |

Local copies (outside the repo): `scratchpad/ux/restrox-ref/` (`dashboard-1920.png`, `np-bill.png`, `STOCK.png`,
`invite.png`, `staff.png`, `customer.png`, `square-restaurant-hero.png`).

### What RestroX does (observed)

* One geometric sans (Poppins-like, larger x-height) at generous sizes: list titles about 18 to 20 px, body 16 px,
  light weight for secondary text, medium for titles. Nothing is smaller than about 14 px.
* One brand colour (red) used for exactly three things: the active nav item, the primary button, the badge count.
  Everything else is white, grey text and 1 px light-grey borders. No shadows on cards, no gradients, no tinted fills.
* Cards: white, 1 px border, 8 px radius, about 14 px padding, equal-height rows. Data is a two-line stack
  (name over muted meta, figures right-aligned).
* Money and quantities are right-aligned in a fixed column; "Rs 3480" style, tabular.
* Mobile: back button in a bordered square, full-width bottom CTA bar, bottom sheets with a grabber, 44 px+ rows.
* Dense information is solved with whitespace, not smaller type.

Honest note: RestroX is not visually fancier than Trevo's components. It looks "finished" because of type size,
one accent, consistent spacing and every screen having real content (photos, names, times).

## 2. Diagnosis: why Trevo looked less refined

Evidence is from Playwright screenshots at 1366x768 and 400x860 taken before the change (the before set was lost when
the scratchpad was wiped; after set and mobile audit are in `scratchpad/ux/refine/after/` and `scratchpad/ux/mobile/`).

1. **The typeface never loaded.** Every `index.html` pulled Inter from `fonts.googleapis.com`. In the browser check
   `document.fonts` reported `Inter: error / unloaded` and `document.fonts.check('14px Inter') === false`, so every
   screen rendered in the OS fallback (SF / Segoe / Roboto), different on each device. A restaurant LAN with no
   internet would never get it either. This is the single biggest "default, not designed" signal.
   Fix: self-hosted `@fontsource-variable/inter` (+ Noto Sans Devanagari for Nepali dish names), imported in
   `packages/ui/src/styles/theme.css`, precached by the PWA.
2. **No base typography.** No antialiasing, no `font-feature-settings`, no tabular figures, no `text-wrap`.
   Prices and quantities in tables did not align. Fix: base layer in `theme.css`.
3. **`frontend/src/index.css` forced `font-family: 'Inter', sans-serif`** on body, overriding the preset stack.
4. **Initials placeholders.** Menu tiles showed "BU", "CO", "FR" in pale mint on a gradient (`pos/src/components/MenuCard.tsx`,
   `ProductDialog.tsx`, `frontend/.../MenuPage.tsx`, `self-order/.../MenuBrowser.tsx`). Four different hand-rolled variants,
   all reading as "image missing". Fix: shared `ItemThumb` (course icon on a soft tint chosen per course).
5. **Seed data without photos** and one bad photo (a university logo on "Pizza") dominate the menu grid. Not a code
   problem, but it makes the demo look unfinished. RestroX/Square screenshots always have food photos.
6. **Mixed radii**: buttons and inputs 6 px, selects 6 px with 8 px menus, cards 12 px, chips full. Now controls 8 px,
   cards/panels 12 px, pills full, menus 12 px.
7. **Dashed "empty" boxes** (`EmptyState`) look like a wireframe. Now a solid card with an icon tile.
8. **Status badges** used a flat border + fill that lost contrast on tinted rows. Now inset-ring pills.
9. **Tiny type**: 38 `text-[10px]` / `text-[11px]` sites in pos/frontend/self-order. Mostly raised to `text-xs` (12 px).
10. **Hand-rolled duplicates**: `frontend/src/components/ui/switch.tsx` was a second Switch with a different size
    (36x20 vs 44x24); it now re-exports `@trevo/ui`. Sixty-odd raw `<button>` remain, mostly nav/chip rows that are
    intentionally custom.
11. **Dead space on sparse screens**: POS Orders showed a pager for one order; Tables/Orders left half the viewport
    empty. Pager is now hidden when there is only one page.
12. **Dark-mode `primary-*` ramp was blue** (`theme.css`), so any dark surface broke the brand. Now emerald.
13. **Touch ergonomics**: header icon buttons 32 to 36 px, `Button size="sm"` 36 px, chips 36 px, quick-add 36 px,
    inputs at 14 px (iOS zooms on focus). Dialogs were centred modals on phones.

## 3. Spec

### Tokens (source: `packages/ui/src/styles/theme.css`, `packages/ui/tailwind-preset.js`)

**Font**: `Inter Variable` (self-hosted), then `Noto Sans Devanagari Variable`, then system. Features
`calt kern ss01 cv05` (open digits, tailed l). Antialiased. `tabular-nums` on `table`, `input`, `.tabular`, `.money`.

**Type scale** (Tailwind utilities from the preset):

| Token | Size / line | Weight | Use |
|---|---|---|---|
| `text-display` | 32 / 40 | 700 | hero KPI |
| `text-title` | 24 / 32 | 600 | page title, KPI value |
| `text-heading` | 17 / 24 | 600 | card and section title |
| `text-body` | 14 / 22 | 400 | copy, table cells, controls |
| `text-caption` | 12 / 16 | 500 | meta, table header, timestamps |

Rules: nothing below 12 px; inputs are 16 px on touch devices (global rule); money is `tabular-nums` and right-aligned.

**Spacing**: 4 px grid. Page gutter 12 (phone) / 16 (tablet) / 24 (desktop). Card padding 16 (20 for stat cards).
Section gap 16 phone, 20 to 24 desktop. Control heights: 32 / 36 / 44 / 48 on pointer devices; on phones
`Button sm` is 44 and `xs` is 40.

**Radii**: control 8 px (`rounded-lg`), small 6 px, card/panel/menu/dialog 12 px (`rounded-xl`), sheet top 16 px, pill `rounded-full`.

**Elevation**: cards use 1 px border plus `shadow-xs`; popovers `shadow-lg`; dialogs `shadow-xl`. Never both a heavy border and
a heavy shadow. Hover on interactive cards raises to `shadow-md`.

**Colour roles**: `primary` emerald 600 (actions, active state), `foreground` ink, `muted-foreground` secondary text,
`border` hairline, `background` page (gray-50 on app shells), `card` white. Status: success green, warning amber,
danger red, info azure (true blue), pending yellow. Brand colour is for actions and active state only, never for
decoration. Placeholder tints (`ItemThumb`): emerald, amber, rose, sky, violet, orange at 50 with 70 percent icons.

**Motion**: 150 ms control state, 200 ms surfaces, curve `cubic-bezier(0.2,0,0,1)`, pressed scale 0.98,
`prefers-reduced-motion` honoured globally.

### Component rules

* Use `@trevo/ui` for Button, Input, Select, Textarea, Switch, Badge, Card, Tabs/SegmentedControl, Dialog, Sheet, DataTable,
  PageHeader, StatCard, EmptyState, ItemThumb. Hand-rolled is allowed only for navigation rows and chips.
* Dishes without a photo: `ItemThumb` (course icon, tinted by course). Never initials.
* Dialog: centred modal from `md` up, bottom sheet under `md` (rounded top, safe-area bottom padding, slide-up).
  Large editors use `Sheet` or `SideDrawer` full-screen on phones.
* Tables: `DataTable`, or `responsive-table` class with `data-label` per cell; becomes cards under 640 px.
* Empty state: icon tile, one-line title, one sentence of next step, optional action. No dashed borders.
* Badges: inset ring, 12 px, semibold, never wrap.
* Focus: 2 px ring at 35 to 40 percent primary; inputs turn the border primary with a 3 px tint.
* Switch: 44x24 visual with an enlarged invisible hit area.

### Layout grid and breakpoints

| Class | Width | Layout |
|---|---|---|
| Phone | 360 to 430 | single column, bottom nav, sticky bottom action bar, 2-up dish tiles |
| Tablet | 768 to 1024 | rail nav, menu grid + order panel (POS), 2 to 3 column cards |
| Laptop | 1280 to 1440 | rail/sidebar, auto-fill tiles (min 176 px), side order panel 24 rem |
| Desktop | 1920+ | content max width centred; do not stretch tables past about 1400 px |

### Do / Don't

* Do load fonts from the bundle. Don't link a CDN font.
* Do keep one accent. Don't tint whole cards with brand colour.
* Do right-align money with tabular figures. Don't mix proportional digits in a column.
* Do give every tappable thing 44 px on phones. Don't rely on 32 px icon buttons.
* Do use `text-xs` as the floor. Don't use `text-[10px]`.
* Do show a quiet placeholder with a course icon. Don't render initials or grey boxes.
* Do hide pagination for a single page. Don't leave controls that do nothing.

## 4. Implementation status

Done: self-hosted fonts, base typography, dark primary ramp, control radii, badge/empty-state/stat-card/data-table/
page-header/tabs/segmented-control/switch refinements, `ItemThumb` in POS menu card, product dialog, dashboard menu
list and grid, QR menu; Dialog becomes a bottom sheet on phones; 16 px inputs on touch; tap-target sizing across
headers, chips, quick-add, table cards; `responsive-table` for the dashboard menu list; Orders pager hidden for one page.

Remaining: real food photos in seed data (and replace the bad Pizza photo), a `Pointer: coarse` size variant so tablets
get 44 px controls too (they keep the 36 px desktop sizes at 820 px), converting the remaining hand-rolled button rows,
and visual passes on Reports plus the Table list/grid views. The floor-layout canvas now has a responsive inspector,
accessible table controls, clearer table status, and save-error feedback; browser verification is still pending.
