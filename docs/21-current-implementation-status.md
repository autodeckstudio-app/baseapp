# 21 - Current Implementation Status

**As checked:** 21 December 2026
**Source of truth:** `main` at `d177a208` (PR #188, released 20 December 2026)
**Shape:** three web apps on Vercel (customer, studio floor, admin) and one Firebase backend in asia-south1. Native store builds are a later decision.

## What is live

| Part | Where | State |
| --- | --- | --- |
| Customer app | app.autodeck.in | Production deploy on `d177a208` (20 Dec 2026). |
| Studio floor app | Vercel `baseapp-studio` | Production deploy on `d177a208`. Redesign (Today, Job page, Bays, Pickups, Inspections, Store orders, Alerts, Memberships, Me) shipped in PR #184. |
| Admin | Vercel `baseapp-admin` | Production deploy on `d177a208`. |
| Backend | Firebase `autodeck-studio` | Tag `deployed-functions` on `34d1055b`. No change to `functions`, rules or indexes between that commit and `d177a208`. |

## Built, waiting to release (23 December 2026)

On work branches, in this order. Each needs functions deployed before its apps.

| Branch | What it does |
| --- | --- |
| `claude/customer-invoice` | Customer opens their own invoice by link (`findMyInvoice`); Admin "Send to customer". |
| `claude/invoice-design` | Plain formal A4 invoice (server PDF and screen). |
| `claude/three-roles` | Roles are customer, studio, admin; Admin is the owner account only (ADR-014). |
| `claude/staff-pin` | Staff sign in with mobile + PIN; Team page sets and resets PINs. |
| `claude/nav-bar-match` | Admin and studio phone bars match the customer bar. |
| `claude/admin-compact` | Admin menu 31 to 22 items; preview pages and Google access requests removed. |
| `claude/studio-compact` | Studio 13 to 10 screens. |
| `claude/staff-polish` | All of the above combined, with the browser tests moved to PIN sign-in and the docs clean-up. |

## Flows connected end to end

Each flow below has the four steps (customer acts, office or floor sees it, staff act, customer sees the result) and server tests:

- Booking, reschedule, cancel, no-show.
- Garage quotes: request, inspection walk-in, staff draft, office check or send back, customer yes or no, reopen, booking from an accepted quote (`createBooking` records it in the same transaction). Alerts for every step are in `functions/src/lib/notification-events.ts`.
- Job stages, delay reports, price changes, service change, approvals for extra work.
- Payments at the studio (cash, manual UPI), offline receipt book, invoices, daily close.
- Pickup and drop with handover, memberships, gifts, papers (RC and insurance) review, protection records, reviews and replies, customer messages.

## Switched off on purpose

| Feature | Why it is off | What turns it on |
| --- | --- | --- |
| GST on bills | No GSTIN yet (owner, 10 Dec 2026). Prices already include GST. | Owner gives the GSTIN and legal name. |
| Store and public car history | Kept off by default in PR #185. | `EXPO_PUBLIC_STORE_RELEASE_ENABLED` / `EXPO_PUBLIC_CAR_REPORT_RELEASE_ENABLED` set to `true` in Vercel, after an owner decision. |
| Online combined checkout for gifts, washes, pickup benefit and quotes | Online money paths; each needs its own payment check. Paying at the studio works today. | Owner decision, then `docs/PAYMENTS-DEPLOY.md`. |
| Connected visit release (one visit bill across services, retained transport) | Runs on the emulator only. | `*_CONNECTED_VISIT_RELEASE` variables for the live project, after an owner decision. |
| Referrals | Parked by the owner (11 Dec 2026). | Owner decision. |
| Native gift payment | Native store builds are not shipped. | A native release. |

## Checks

- `pnpm verify`: repository checks, lint, typecheck, unit tests, build.
- `pnpm test:render`: screen render tests for all three apps (added to CI on 21 Dec 2026).
- Emulator suite and the cross-app browser suite (`qa-browser`) run in CI. The last six runs on `main` and pull requests were green.

## Known small gaps

- A quote the customer said yes to but has not booked yet is not counted in the office queue; the office gets one alert when the customer says yes.
- The customer is not told when staff mark the car as arrived for inspection; they hear when the price is ready.

## Reading the older plans

- [`16-build-phases.md`](16-build-phases.md) is the original forecast and scope sequence.
- [`20-v1-product-scope.md`](20-v1-product-scope.md) defines the original minimum end-to-end test.

They are kept for product history. Their checkboxes were never kept up to date; use this document and CI instead.
