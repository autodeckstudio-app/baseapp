# QA test plan and results

Result words: **Pass** means a test ran in CI and asserted it. **Known bug** means
an `it.fails` test ran and proved the bug is still there (CI stays green; the
test flips when the fix lands). **Fail** means it ran and failed. **Not run**
means it is written but has not run yet, with the reason.

Backend results: CI run 48051886452, emulator job (Firestore, Auth, Storage
emulators, demo project). 2,526 tests passed, 7 skipped, 0 failed, including
every ZZ-QA suite below. Browser results: see `run-results.md`.

| Area | Scenario | Automated | Result |
| --- | --- | --- | --- |
| Contract | Every backend function the Admin, Studio and Customer apps call exists (217 functions) | yes, unit | Pass |
| Contract | No em dash or emoji in shipped copy, all three apps | yes, unit | Pass |
| A Catalogue | Core car sizes: Compact SUV stores SUV, no retired luxury | yes, unit | Pass |
| A Catalogue | No app hard-codes a size list with the retired luxury size | yes, unit | Known bug QA-05 |
| A Catalogue | Studio and Customer get the same services, names, descriptions, prices | yes, emulator | Pass |
| A Catalogue | Admin readback of the published menu equals Studio and Customer | yes, emulator | Pass |
| A Catalogue | Admin live list agrees with the published menu for every service | yes, emulator | Pass |
| A Catalogue | Tile price equals price charged, every car size, as customer, staff and admin | yes, emulator | Pass (4 sizes) |
| A Catalogue | Size-priced services have a price for every size (fixed-price PPF excluded) | yes, emulator | Pass |
| A Catalogue | A direct admin price edit is refused (must go through Review and publish) | yes, emulator | Pass |
| A Catalogue | Brake, tyre, oil and filter sub-options | no | Not run: the catalogue copy in the repo (19 Nov) has none; needs today's live catalogue (gap G10) |
| B Price edit | Staff raises one job: catalogue and a second job on the same service unchanged | yes, emulator | Pass |
| B Price edit | Price down with a reason before payment; payment charges the new total | yes, emulator | Pass |
| B Price edit | Every edit writes one Price changes row with who, why, before, after | yes, emulator | Pass |
| B Price edit | Every edit alerts each active admin and tells the customer "Price updated" with no internal wording | yes, emulator | Pass |
| B Price edit | Other studio's staff and customers cannot edit | yes, emulator | Pass |
| B Price edit | Locked once the invoice is issued, for staff and admin | yes, emulator | Pass |
| B Price edit | Reason required; zero or negative total refused | yes, emulator | Pass |
| B Price edit | Raise after part payment, customer pays only the difference | yes, existing suite | Pass (set-job-prices) |
| C Admin to Studio | Admin booking for a customer shows on Studio for that day, same price | yes, emulator | Pass |
| C Admin to Studio | Customer sees the same job and price, no staff identity or notes | yes, emulator | Pass |
| C Admin to Studio | Other customer and other studio's staff do not see it | yes, emulator | Pass |
| C Admin to Studio | Admin reschedule moves it on Studio and on the customer booking | yes, emulator | Pass |
| C Admin to Studio | Office note typed while booking on behalf stays internal | yes, emulator | Known bug QA-03 |
| Cross-app | One job from admin booking to invoice, checked from all three roles at every step | yes, emulator | Pass |
| D Quote | New walk-in starts unpriced, quote requested, cannot be paid as Rs 0 | yes, emulator | Pass |
| D Quote | Inspection with rating and damage notes, finalized, bound to the customer | yes, emulator | Pass |
| D Quote | Quote sent, customer approves, work starts, staff cash, one invoice for the quoted amount | yes, emulator | Pass |
| D Quote | UPI: staff refused, office records it | yes, emulator | Pass |
| D Quote | Double tap on Approve: one approval | yes, emulator | Pass |
| D Quote | Double tap on Record payment: one payment, one invoice | yes, emulator | Pass |
| D Quote | Customer never answers: no payment, work cannot start | yes, emulator | Pass |
| D Quote | Customer declines: payment refused | yes, emulator | Pass |
| D Quote | Customer answers a changed quote: refused | yes, emulator | Pass |
| D Quote | Staff cannot send a quote; another customer cannot approve it | yes, emulator | Pass |
| D Quote | Zero, negative and over-limit quote lines refused | yes, emulator | Pass |
| D Quote | Staff sets the price verbally, work starts, cash for exactly that amount | yes, emulator | Pass |
| D Quote | Price change after approval refused; cancel before quote, after quote sent; declined quote closes | yes, existing suite | Pass (quote-on-request-walkin) |
| D Quote | Phone-only walk-in cannot get a sign-up code until staff save an email | yes, emulator | Pass (current rule, see QA-08) |
| D Quote | Walk-in saved with email signs in later and sees the same job and price | yes, emulator | Pass |
| D Quote | Offline or slow network | no | Not run (gap G6) |
| E Roles | Read matrix: 14 documents x 6 roles (customer A, customer B, staff, other studio's staff, admin, signed out) | yes, emulator | Pass (84 cases) |
| E Roles | Direct writes denied: 9 documents x 6 roles | yes, emulator | Pass (54 cases) |
| E Roles | Price changes log: staff and customer denied, admin allowed | yes, emulator | Pass |
| E Roles | Staff cannot read an admin's price alert | yes, emulator | Known bug QA-02 |
| E Roles | Customer job view strips notes, staff identity, unknown fields | yes, unit | Pass |
| F Fragile | Checklist tick then untick; fast tick, untick, tick; all ticks then all unticks | yes, emulator | Pass |
| F Fragile | Untick a check the service no longer lists | yes, emulator | Known bug QA-01 |
| F Fragile | Garage gets the garage inspection checklist | yes, emulator | Pass |
| F Fragile | Inspection photo: upload URL, bytes, attach; other job's photo refused | yes, emulator | Pass |
| F Fragile | Cancelled walk-in shows Cancelled to the customer, nothing to pay | yes, emulator | Pass |
| F Fragile | Pickups Confirm and Decline | yes, existing suite | Pass (pickup-confirm-decline) |
| F Fragile | Advance payment and no-show | yes, existing suites | Pass (advance-*, booking-noshow) |
| F Fragile | Refund display | yes, existing suites | Pass (money-refund, booking-cancel-money) |
| F Fragile | Endless loading from IAM and CORS on live | yes, live read-only browser | Not run: needs saved ZZ-QA logins (gap G5) |
| Browser | Sign-in screens of all three apps load and settle, phone and desktop | yes, Playwright | see run-results.md |
| Browser | Studio Today and job page show the admin-booked car with the edited total | yes, Playwright | see run-results.md |
| Browser | Admin Price changes shows the edit | yes, Playwright | see run-results.md |
| Browser | Customer sees In progress, the same total, and "Price updated" | yes, Playwright | see run-results.md |
| Browser | Customer B sees the studio quote with Approve | yes, Playwright | see run-results.md |
