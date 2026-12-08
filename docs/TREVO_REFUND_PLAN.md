# Return and refund with a manager PIN (plan, not built)

Owner's rule (8 Dec 2026): any staff member may do a return or refund if a manager enters a PIN.

## What staff see
1. Orders > Recently Paid > open the bill > **Return / refund**.
2. Pick the dishes and how many, pick a reason, pick how the money goes back (Cash or QR).
3. A box asks **Manager** (name) and **PIN**. The manager types it on the same phone or counter.
4. The credit note is saved and a refund slip prints.

The manager does not sign in and the staff member stays signed in.

## How it works in Frappe
- **PIN storage:** a separate one-way hashed secret on the manager's User, using Frappe's own helpers:
  `update_password(user, pin, doctype="User", fieldname="trevo_pin")` and
  `check_password(user, pin, doctype="User", fieldname="trevo_pin", delete_tracker_cache=False)`.
  No new field holds the PIN, and nobody (including administrators) can read it back.
- **Setting it:** Settings > Staff > a manager sets their own PIN (4 to 6 digits). Another manager may
  reset it, never view it.
- **Checking it:** one whitelisted POST method does everything: check that the chosen person is an
  enabled manager of this branch, check the PIN, then create the return. The PIN is never checked in a
  separate call, so the screen cannot skip it.
- **Wrong tries:** after 5 wrong PINs for a manager, refuse for 5 minutes and write it to the log.
- **Permissions:** staff get no extra role. Only this method creates the return, after the PIN passes.
- **The document:** ERPNext's own POS return (`make_return_doc("POS Invoice", bill)`), so it cannot
  return more than was sold. The app already makes the matching Sales Invoice credit note
  (`trevo_invoicing`) and does not put cooked food back into stock (`trevo_stock`).
- **Record:** who asked, which manager approved, reason and time, kept on the return.
- **IRD:** the credit note reaches IRD only through `trevo_compliance` (step 3). No IRD code in ury.

## To test on a copy before it ships
Full and part return; returning twice; wrong PIN and lock; a non-manager's PIN; closing a session that
contains a refund (expected cash must go down); reports; stock unchanged.

## Questions for the owner
1. Part of a bill (some dishes) as well as the whole bill? Recommended: both.
2. Money back by cash even if the guest paid by QR? Recommended: allow, and record it.
3. Any time limit, for example only within 7 days? Recommended: no limit, the manager decides.
4. Should the same PIN also be asked to cancel an order already sent to the kitchen?
