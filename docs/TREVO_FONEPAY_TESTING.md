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
