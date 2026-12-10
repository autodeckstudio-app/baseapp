# AutoDeck QA automation

All test records are fake and start with ZZ-QA. Emulator runs use a `demo-`
project id, which Firebase can never route to a live project.

## Commands

| Command | What runs | Time |
| --- | --- | --- |
| `pnpm test` | includes the cross-app contract checks (no emulator) | 2 to 3 min |
| `pnpm qa:smoke` | contract checks, cross-app scenario, quote on request, roles matrix, browser load checks | about 10 min |
| `pnpm qa` | everything: all QA backend suites, the existing emulator suite, browser tests of all three apps | 30 to 45 min |
| `pnpm qa:live` | read-only checks on the live apps; writes are blocked in the browser | about 10 min |

Local needs: Node 20+, pnpm 9, Java 21, and firebase-tools 13 (`FIREBASE_BIN=/path/to/firebase`, otherwise `npx firebase-tools@13`).

## Where things are

| Path | What |
| --- | --- |
| `functions/src/test/unit/qa-cross-app-contract.test.ts` | app to backend links, copy rules, car sizes, customer job projection |
| `functions/src/test/qa/qa-fixtures.ts` | ZZ-QA world: admin, staff, two customers, cars, a quote-on-request garage service and a wash |
| `functions/src/test/qa/*.emulator.test.ts` | owner rules A to F and the cross-app scenario |
| `functions/src/test/qa/qa-seed-e2e.ts` | seed for the browser tests (full catalogue copy, users, two scenarios) |
| `qa/e2e/*.spec.ts` | Playwright, phone 390x844 and desktop |
| `qa/report/index.html` | HTML report; failed tests keep a screenshot, video and trace |

## Known issues kept visible without blocking CI

Tests written as `it.fails(...)` describe a bug that exists today. They pass
while the bug is there and fail once it is fixed, which is the signal to change
them to `it(...)`. Each one names its QA number from `proposed-fixes.md`.

## Live logins (for `pnpm qa:live` signed-in screens)

Use dedicated ZZ-QA Google accounts, one per role, never a real staff or
customer account. On your own computer:

```
node qa/save-live-login.mjs admin https://admin.autodeck.in
node qa/save-live-login.mjs studio <studio url>
node qa/save-live-login.mjs customer https://app.autodeck.in
```

The files land in `qa/.auth/` (git-ignored). For CI, store them as GitHub
secrets and write them to `qa/.auth/` in the job; never commit them or paste
them in chat.
