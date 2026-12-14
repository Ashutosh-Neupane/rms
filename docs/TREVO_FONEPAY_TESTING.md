# Fonepay: what is tested and what is not (updated 14 Dec 2026)

**Real Fonepay was not called.** A web search found no public test credentials or official developer pages
(the only sources were an unofficial integration guide and a community starter project). Fonepay gives test
(UAT) access through the partner bank. The test host in our code (`dev-merchantapi.fonepay.com`) is therefore
unconfirmed.

**Tested on a throwaway copy with Fonepay pretended** (`requests.post` replaced, nothing left the machine):
test host used in test mode; request signed with HMAC-SHA512 of `AMOUNT,PRN,MERCHANT,REMARKS1,REMARKS2`;
password never stored in the payment log; status stays Pending until Fonepay says success; a bill with Fonepay
money is refused until Fonepay confirmed it; a second check does not record twice; an amount above the bill is
refused.

**Not tested:** that Fonepay accepts our request format and signature, the real response fields
(`qrMessage`, `paymentStatus`, trace id), QR expiry on their side, refunds of Fonepay money.

**Offline:** Fonepay, payment and the final bill are blocked with a clear message; only an estimate slip can be printed.

**Needed from the owner:** Fonepay UAT merchant code, username, password and secret key from the bank, plus the
current merchant API document, so the request format can be checked against the real test server.

## 14 Dec 2026: research and real test attempt

- Found a Fonepay Dynamic QR document (v1.1, Jul 2024) copied in a public GitHub demo. It names the test host
  `https://uat-new-merchant-api.fonepay.com/api` (we used `dev-merchantapi...`; code now uses the UAT host above),
  the same two endpoints, and the same signature rule. **Our signature matches the document's own example** (checked).
- The same document lists test credentials (merchant `fonepay123`, secret `fonepay`, user `bijayk`). They are not from an official page.
- **Neither test host exists in public DNS** (checked with 8.8.8.8). Only `merchantapi.fonepay.com` (live) answers. So the
  test server cannot be reached from here; it is probably only open to partner IPs or a VPN. Nothing was sent to live.
- **Result: real Fonepay still not proven.** Fonepay or the bank must give UAT access (and whitelist our IP).

## Request and response log

Every call to Fonepay (QR request, status check, and network failures) is saved in **Trevo Fonepay Log**:
time, call, PRN, bill, HTTP status, request and response. Merchant username, password and signature are removed
before saving. A daily job deletes logs older than **120 days**. Tested on a copy: 3 calls logged, no secrets in the
log, a 121-day-old row deleted.

## 14 Dec 2026: every-case hardening (compared with the older SaathimartQr app)

Rules now in the code (all covered by `trevo/trevo/api/test_trevo_fonepay.py`, 41 tests against a pretend Fonepay):

- **A QR is finished only when Fonepay says so.** Cancelled and Expired QRs are still asked about, because the guest can
  scan a closed screen. A payment that arrives late is recorded and the cashier is told.
- **Paid is final** (the row is locked, so two checks cannot both record it). Cancelling a QR never cancels a paid one.
- **If Fonepay cannot be reached, nothing is cancelled or expired on that evidence.** The screen says so; the bill is
  refused with "could not reach Fonepay" (not "not paid") until Fonepay answers.
- **A new QR is made first, the old one is retired after.** If Fonepay refuses the new QR, the old one stays usable.
  If an earlier QR was paid meanwhile, no new QR is made (no double charge); part-paid bills get a QR for the rest.
- **Two tills on one bill:** the bill row is locked while a QR is made; the second till reuses the first QR.
- **The browser is never trusted for "paid".** Only Fonepay's own answer, read by the server, marks a QR Paid.
- **Cancel needs write permission** on the bill; a wrong amount from Fonepay is noted, not hidden; money that arrives after
  the bill closed (or a cancelled bill that had Fonepay money) is flagged with "refund it in the Fonepay portal".
- **"Failed" is not final:** Fonepay may say failed for one attempt and the guest can scan the same QR again, so a Failed QR is still asked about.
- **Switching Fonepay off does not switch the money check off:** a bill with a Fonepay payment row still needs confirmed money.
- **A 10-minute job** re-asks QRs once after they run out (+60 s) and records late money; it stops after two Fonepay errors.
- **Test server address is a setting** (Settings > Payments, shown in Test mode, must start with `https://`), because the two
  addresses we found disagree and neither resolves from here.
- Credentials are trimmed; secrets are never logged or returned.

**Deploying on an existing site:** run `bench migrate` (new fields `last_checked_at`, `note`, `test_api_url`) and restart
the bench, together with this code. Until then Fonepay is off on that site, and nothing changes.

**Still not proven:** the real Fonepay (see above). Source of the comparison: the SaathimartQr `fonepay` branch (not changed).
