# QA run results, 8 Dec 2026

All runs are GitHub Actions on PR #144 (branch `test/qa-automation`, on top of
staging 127cab9, which includes the quote-on-request fix from PR #142).
Emulators only, demo project `demo-autodeck-qa` / `demo-autodeck-ci`. No live
data was read or written.

## Backend (emulator job)

Run 48051886452: **2,526 passed, 7 skipped, 0 failed** (143 files). This is the
existing suite plus the ZZ-QA suites:

| Suite | Tests | Result |
| --- | --- | --- |
| qa-catalogue-parity (A) | 10 | all pass |
| qa-price-edit (B) | 7 | all pass |
| qa-admin-to-studio (C and cross-app) | 6 | 5 pass, 1 known bug proven (QA-03) |
| qa-quote-on-request (D) | 14 | all pass |
| qa-roles-matrix (E) | 143 | 142 pass, 1 known bug proven (QA-02) |
| qa-fragile (F) | 8 | 7 pass, 1 known bug proven (QA-01) |
| qa-cross-app-contract (unit, in `pnpm test`) | 12 | 11 pass, 1 known bug proven (QA-05) |

"Known bug proven" tests are `it.fails`: they ran and showed the bug exists.

Earlier runs failed only on mistakes in the new tests (wrong field names, a
test harness setup error, a too-strict regex). Each was fixed in the test, never
by changing app code. The one real failure among them is QA-01 (checklist).

## Browser (qa-browser job)

Run 48065549276: **15 passed, 1 flaky** (16 tests: 8 at 390x844, 8 at desktop).
The flaky one was my loading check mistaking the customer's "Step 1 of 4" stage
meter for a spinner; fixed in the next commit.

| Test | Phone | Desktop |
| --- | --- | --- |
| Customer sign-in loads and settles | pass | pass |
| Customer services (signed out) loads and settles | pass | pass |
| Studio sign-in loads and settles | pass | pass |
| Admin sign-in loads and settles | pass | pass |
| Studio Today and job page show the admin-booked car, In progress, edited total, white theme, clean copy | pass | pass |
| Admin Price changes shows the staff edit, white theme, clean copy | pass | pass |
| Customer A sees In progress, the same total, "Price updated", nothing internal | pass | pass |
| Customer B sees the studio quote lines and Approve quote | pass | pass (after retry) |

Sign-in in these tests goes through the Auth emulator's Google page, the same
Google-only path the live apps use.

### What the browser run showed that the backend tests could not

Read from the page text printed by the failing attempts while tuning the tests:

- QA-09: the quote screen says "Line prices are before GST. The total includes GST." while the total is the plain sum of the lines (GST is off).
- QA-10: a quote-on-request walk-in tells the customer "Taking longer than planned" at check-in, and Studio lists it under "Needs attention first".
- QA-11: while a studio quote waits for the customer, the Bookings card says "will start shortly" and "Your quotes" says "No custom quotes yet".

## Recordings

Every failed browser attempt saved a screenshot, a video and a trace in the
`qa-browser-report` artifact of its CI run (open the run on GitHub, Artifacts).
The final run has no failures, so it has no recordings. Backend tests are not
visual and have no recordings; their failure text is in the job log.
