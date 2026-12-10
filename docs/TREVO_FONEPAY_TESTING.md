# Fonepay: what is tested and what is not (10 Dec 2026)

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
