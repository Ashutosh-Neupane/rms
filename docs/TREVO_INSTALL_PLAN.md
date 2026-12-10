# One-tap install on iPhone and Mac (findings, 10 Dec 2026)

Trevo is already an installable web app (PWA): the waiter/cashier app (`/pos/`), the kitchen (`/kitchen/`), the
manager app (`/trevo/`) and the guest menu (`/order/`) each have a manifest, icons, a service worker and the
Apple home-screen tags. This is the same approach Frappe HR uses on phones. No App Store is needed.

## What each device can do
| Device | Install | One tap? |
|---|---|---|
| iPhone / iPad | Safari: Share, then Add to Home Screen. (Newer iOS also allows it from other browsers' Share menus.) Apple does not allow a website to trigger the install itself. | No. Two taps, steps shown on screen. |
| Mac | Safari 17+: File, Add to Dock. Chrome or Edge: install icon in the address bar. | Chrome/Edge: yes (button). Safari: menu. |
| Android | Chrome install prompt | Yes (button). |

## What was added
Settings, Install the app: shows the browser's real Install button where allowed, the exact iPhone and Mac Safari
steps where not, and a QR code per app (waiter, kitchen, manager) to scan from a phone.

## Important: https is required
Installing and offline use both need a secure address (https). `localhost` is allowed, a plain `http://192.168...`
address on the restaurant Wi-Fi is not. For a server inside the restaurant we need a name with https, for example
a real domain whose certificate is obtained by DNS and pointed at the local address, or a local certificate
installed on each phone. The Install page warns when the address is not secure.

## A real store app (optional, later)
A wrapper app (Capacitor) could go on the App Store and Play Store. It needs an Apple developer account
(about 99 USD a year), review by Apple, and gives no benefit beyond push notifications and printer access that the
web app cannot do. Not recommended until a customer asks for it.

## Needs the owner
- The public address (domain) the restaurants will use, with https.
- Test on a real iPhone once the address is https.
