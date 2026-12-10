# Making Trevo look designed, not generated (plan)

Method: Impeccable's rules for an **Operate** screen (people finishing a task, mostly on a phone, often in a
hurry): scannable, consistent, calm. Brand shows in small precise details, not decoration. Reviewed
on 10 Dec 2026 from screenshots at 360 and 1366 px.

## Fixed during the review
- Table card: the Estimate button ran off the card on a phone.
- Settings on a phone: every tile was 26 px wider than the screen and cut off on the right.

## What still reads as "generated"
1. **Dashboard:** five equal cards, each a small icon, big number and label. This is the "hero metric"
   template. Plan: one line that answers "how is today going" (sales, bills, tables busy), then the
   hour chart, then the list. No icons in boxes.
2. **POS dish tiles:** a pastel square with a generic icon in place of a photo. Plan: real photos when the
   owner has them; until then a compact text row (name, price, add) which is faster to scan on a phone.
3. **Same-size cards everywhere** (Settings, tables, stats). Plan: Settings becomes a plain grouped list
   with dividers; keep cards only for tables, where each one is a real object.
4. **Green on everything:** the primary green is used on buttons, chips, links, icons, dots and tinted
   icon boxes. Plan: green only for the main action and the current choice. Status uses its own colours
   (free, busy, ready, late) and nothing else is tinted.
5. **Type:** one font, but sizes and weights vary page to page. Plan: one fixed scale (about 12, 14, 16,
   20, 28 px), two weights, numbers in tabular figures so prices line up, no uppercase tracking labels.
6. **Spacing and headings:** page titles, subtitle and gaps differ per page. Plan: one page header and one
   spacing rhythm used by all pages (step 4 of the owner's task).
7. **Empty and test data on show:** "abc" rooms, a university banner as a pizza photo, "momo12".
   Not a design fault, but it makes every screenshot look fake. Clear before real use.
8. **Details nobody draws:** focus ring, text selection colour, scrollbars, button press state, disabled
   state, loading skeletons on every list. Plan: one pass, using the app's colours.

## Order of work (one commit each, tested at 360 and 1366)
1. Tokens: type scale, spacing scale, a smaller colour set, in `packages/ui` only.
2. Shared page header and list/row components; move Settings and Staff to them.
3. Payment screen and table cards (the screens used all day).
4. Kitchen screen on a phone.
5. Dashboard rewrite.
6. Menu and table editors on a phone.
7. Details pass (states, focus, selection) and a final side-by-side review.

## Needs the owner
- Real dish photos, or agree to the text rows.
- The logo (the clover is a placeholder) and one brand colour.
- Whether the new look may change the layout of the POS order screen.
