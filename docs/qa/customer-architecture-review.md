# Customer experience and scaling review

Reviewed against main c05dba0170e2536940aab3730c6a4cc589e14c4a, with changes split across PRs. Recheck the integrated build after review. All measurements below use synthetic data or the emulator. Production capacity is unmeasured.

## Findings and sequence

| Priority | Evidence | Change or next action |
| --- | --- | --- |
| Release | A service plus extras could share a cache key with a different service. The selected preview time could survive a failed or changed availability response. | PR #247 isolates the selection, bounds previews, and requires a matching response before Continue. Booking remains subject to server capacity checks. |
| Release | Installation was offered only after opening You. Switching tabs dispatched both index navigation and scroll reset. | PRs #245 and #246 address install capture and tab state. Test the installed icon and real Back behaviour on each platform. |
| High | Each subscriber invalidated the catalogue on its own. Home and Services also requested fresh reads after a publication. | PR #248 shares the signal and pending read, with an account-scoped in-memory fast path for service details. Measure route code transferred on a production export. |
| High | Home and Bookings can poll the same complete visit history every 60 seconds. Background tabs continued to poll. | Share overlapping job page reads by scope, query and cursor. Skip healthy polls in a hidden browser and refresh on return. Keep retry and unsubscribe per consumer. |
| High | getMyBookings in apps/customer/src/lib/booking-service.ts reads every matching booking. getCustomerJobs returns 25 per page, but the client currently follows every cursor. | Separate active and actionable records from history, then request older pages on demand. Preserve pending approvals, unpaid invoices and unresolved older visits even if outside the newest page. Avoid a blind limit. |
| High | getAvailability queries jobs once for each eligible bay. createBooking rechecks occupancy under a capacity transaction. | Measure read counts, transaction retries, conflict rates and p95 latency on a seeded isolated backend as bay count and concurrent requests rise. Preserve idempotency, price validation and capacity guards. |
| Medium | Booking detail, Garage detail and confirmation combine data fetching, state and UI in large route modules. | Extract one journey at a time behind behaviour tests. Start with visit history and status selectors. Route size alone is not evidence of slow rendering. |

## Repeatable client benchmark

Two instances of listenToSafeJobs with the same signed-in identity, filter and page boundaries start together. Stub the callable with 25 jobs per page. Count calls through the first result and again at the next healthy polling interval. Both consumers must receive the full, deduplicated list. The code exercises actual client pagination with simulated server results. The figures are calls per refresh, not timings or billed database reads.

| Records | Before | Shared overlapping requests |
| ---: | ---: | ---: |
| 25 | 2 | 1 |
| 100 | 8 | 4 |
| 500 | 40 | 20 |
| 1,000 | 80 | 40 |

Staggered reads can still cost the original amount. No completed pages are retained by this change. A single 1,000-record history still needs 40 sequential requests. Run the regression with `pnpm --filter @autodeck/customer exec vitest run src/lib/customer-job-read.test.ts`.

## Phone review and flow acceptance

Use the correct PR or integrated build. The customer Vercel configuration enables automatic deployments only on main. Verify the backend target before testing. Use the seeded demo environment for writes. Never make a real booking, payment or cancellation during QA.

| Flow | Pass condition |
| --- | --- |
| Install | Open the customer app origin directly in Safari or Chrome. Add as a web app and launch from the new icon. No address bar on internal pages. System status area, keyboard and bottom navigation do not obscure controls. Installation help stays hidden in standalone mode. |
| Home and account | Active work, payment and reminders take precedence over install help. A different account sees none of the previous account’s cars, prices, bookings or draft details. |
| Garage to You and back | Open a car, choose Protection, switch to You, return to Garage. Verify car, subtab and position. Tap Garage again to return to its root. Browser Back returns predictably without a new document. |
| Services to confirmation | Check cold deep link, warm details, vehicle changes, add-ons, slot withdrawal, failed refresh, double tap and retry. Only a fresh matching time can continue. One submitted intent creates at most one booking. |
| Customer to Studio to Admin | Follow work, approval, handover, invoice, cancellation and refunds in the emulator. Validate payment provider callbacks separately in test mode. |
| Visual and accessibility | Inspect 360, 390 and 430 CSS px, landscape, large text and reduced motion. Check focus order, readable contrast, labelled actions, safe areas and keyboard. Include VoiceOver and TalkBack on hardware. |
| Connection | Disconnect during browsing, after a time selection and during a pending submission. Ensure the user can recover, stale data is identified, and no unverified payment or confirmation is displayed. |

For a Mac, use Xcode’s Simulator with Safari for more screen sizes. A physical iPhone is the primary check for installed launch, safe areas, external handoffs and gestures. The current release is Expo web. A signed native build would require its own acceptance pass.

## Tooling and evidence boundaries

- The 360px walk detects page overflow, response errors and stalled loads across customer, Studio and Admin routes. It cannot judge typography, visual hierarchy, touch comfort or exact native appearance.
- Record signed-in cold and warm navigation separately. Inspect the screenshots and the actual timings. Browser automation includes test-driver overhead.
- Use the emulator for correctness, including concurrency collisions and duplicate submissions. Run production-like load tests only against an isolated, explicitly configured test environment. No live traffic generation or real transactions.
