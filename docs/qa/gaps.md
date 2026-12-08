# QA gaps: what the automated tests cannot prove yet, and why

Updated 8 Dec 2026.

| # | Gap | Why it is not covered | What would close it |
| --- | --- | --- | --- |
| G1 | IAM invoker bindings on live callables (the "endless loading" family) | Emulators have no Cloud Run IAM. A callable deployed without `allUsers` invoker fails only on live. | Live read-only browser run (`pnpm qa:live`) with saved logins; also `scripts/verify-callable-invoker.sh` after every functions deploy. |
| G2 | Storage bucket CORS for inspection photos and staff documents | Emulator Storage ignores bucket CORS. | Live read-only run opens the inspection and documents screens; an actual upload is a write, so it needs the live write decision (G7). |
| G3 | Razorpay payments, refunds and webhooks | Never called live by rule; tests use the payment mock. | Razorpay test mode keys on a staging project, if you want it. |
| G4 | Push notifications and WhatsApp or SMS delivery | Real sends are off by rule. Tests check the notification record, not delivery. | A staging project with a test device. |
| G5 | Signed-in browser checks on live | All three web apps are Google-only. Claude cannot sign in to Google for you. | One person signs in once per role with the ZZ-QA test Google accounts and saves the login (`node qa/save-live-login.mjs`). |
| G6 | Offline or slow network on the phone | Partly testable (Playwright can throttle), not written yet. | Add network throttling to the browser suite. |
| G7 | Live write tests (bookings, quotes, payments, invoices on the real project) | Waiting on your decision about invoices: an invoice on live takes the next real invoice number and cannot be deleted. | See the question in the summary. |
| G8 | Admin sign-in server session route in emulator mode | Admin login uses a server session route with the Admin SDK; it should work against the Auth emulator but has not been run here yet. | First `qa-browser` CI run. |
| G9 | Native iOS and Android builds | Not shipped yet; every app ships as web. | Later. |
| G10 | Brake, tyre, oil and filter sub-options and the Compact SUV garage type | The only catalogue copies in the repo (fixture of 19 Nov, public-service-catalogue.json of 5 Dec) have no such services, so the parity tests cover what is there. | A read-only export of today's live catalogue into the fixture, or the live read-only run. |
