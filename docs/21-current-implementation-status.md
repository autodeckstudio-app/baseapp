# 21 - Current Implementation Status

**As checked:** 23 December 2026, from Vercel and the `deployed-functions` tag
**Shape:** three web apps on Vercel (customer, studio floor, admin), the public site, and one Firebase backend in asia-south1. Native store builds are a later decision.

## What is live

| Part | Where | Built from |
| --- | --- | --- |
| Customer app | app.autodeck.in | `5f16893` |
| Studio floor app | Vercel `baseapp-studio` | `5f16893` |
| Admin | Vercel `baseapp-admin` | `5f16893` |
| Public site | autodeck.in | `6cff422` (the site part of release 3, released early) |
| Backend | Firebase `autodeck-studio` | Tag `deployed-functions` on `5f16893` |

## The plan: three releases

| Release | What it holds |
| --- | --- |
| 1. Fix | Money, privacy, booking price and access faults; alerts that retry; story circles on Home; removal of unused code. Backend first, then the apps. |
| 2. Sell | One stock system, store payments and returns, counter sales in Admin ([rules](STORE.md)). The store stays off until the owner opens it. |
| 3. Grow | Check-ups that work offline, one-screen car arrival with a check-in code, before and after photos, service pages on the public site, admin bookings and month downloads ([checklist](ui-checklist.md)). |

## Flows connected end to end

Each flow below has the four steps (customer acts, office or floor sees it, staff act, customer sees the result) and server tests:

- Booking, reschedule, cancel, no-show.
- Garage quotes: request, inspection walk-in, staff draft, office check or send back, customer yes or no, reopen, booking from an accepted quote (`createBooking` records it in the same transaction). Alerts for every step are in `functions/src/lib/notification-events.ts`.
- Arrival and ready photos of the car: staff take them, the customer sees them on the visit page (private files, opened through short-lived links).
- Problem reports: from customers (messages) and from staff (Staff requests in Admin).
- Job stages, delay reports, price changes, service change, approvals for extra work.
- Payments at the studio (cash, manual UPI), offline receipt book, invoices, daily close.
- Customer pays later: staff ask, only the admin allows it, the car goes home, and the amount waits in Admin Payments ("to collect") with an alert every morning until it is paid. No day limit. Works for one service or a whole shared visit (`setPayLater`).
- Pickup and drop with handover, memberships, gifts, papers (RC and insurance) review, protection records, reviews and replies, customer messages.

## Switched off on purpose

| Feature | Why it is off | What turns it on |
| --- | --- | --- |
| GST on bills | No GSTIN yet (owner, 10 Dec 2026). Prices already include GST. | Owner gives the GSTIN and legal name. |
| Store and public car history | Kept off by default in PR #185. | `EXPO_PUBLIC_STORE_RELEASE_ENABLED` / `EXPO_PUBLIC_CAR_REPORT_RELEASE_ENABLED` set to `true` in Vercel, after an owner decision. |
| Online combined checkout for gifts, washes, pickup benefit and quotes | Online money paths; each needs its own payment check. Paying at the studio works today. | Owner decision, then `docs/PAYMENTS-DEPLOY.md`. |
| Connected visit release (one visit bill across services, retained transport) | Runs on the emulator only. | `*_CONNECTED_VISIT_RELEASE` variables for the live project, after an owner decision. |
| Hindi | Only about one text in ten is translated. Gujarati was removed (owner, 23 Dec 2026). | All texts translated and checked, then add Hindi to `LANGS` in `packages/ui/src/language/index.ts`. |
| Referrals | Parked by the owner (11 Dec 2026). | Owner decision. |
| Native gift payment | Native store builds are not shipped. | A native release. |

## Checks

- `pnpm verify`: repository checks, lint, typecheck, unit tests, build.
- `pnpm test:render`: screen render tests for all three apps (added to CI on 21 Dec 2026).
- Emulator suite and the cross-app browser suite (`qa-browser`) run in CI.

## Known small gaps

- A quote the customer said yes to but has not booked yet is not counted in the office queue; the office gets one alert when the customer says yes.
- The customer is not told when staff mark the car as arrived for inspection; they hear when the price is ready.

## Reading the older plans

- [`16-build-phases.md`](16-build-phases.md) is the original forecast and scope sequence.
- [`20-v1-product-scope.md`](20-v1-product-scope.md) defines the original minimum end-to-end test.

They are kept for product history. Their checkboxes were never kept up to date; use this document and CI instead.
