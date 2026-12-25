# Backend standard: what is true today

Updated 13 December 2026. Where this file and the code disagree, the code wins
and this file is fixed in the same change.

## Proven by a check

| Rule | Where it lives | Check |
| --- | --- | --- |
| Every collection the code touches is declared once | `packages/database/src/collections.ts` (`COLLECTIONS`, `SUBCOLLECTIONS`) | `collections` (0 open) |
| Code names collections through the registry | registry imports | `raw-collection-literals` (52 open, all in tests and plain `.cjs` scripts) |
| A screen query has a backing index | `firestore.indexes.json` | `functions/src/test/unit/query-indexes.test.ts` (field names and sort direction) |
| Each role has a rules test per collection | `functions/src/test/qa` roles matrix | `rules-role-tests` (73 open) |
| Shared types are not redefined in an app | `packages/core/src/types` | `shared-types` (45 open) |
| Request and response shapes are defined once | `functions/src/schemas` (zod, `.strict()`) | typecheck in every app |

Run them all with `pnpm checks`, or everything with `pnpm verify`.

## Visit status: one write path

The job status is authoritative after the car is booked in. The booking status
mirrors it only on arrival (`ACTIVE`) and delivery (`COMPLETED`), through
`bookingStatusAfterJob` in `packages/core/src/visit-status.ts`, applied by
`advanceJobStatus` in the same transaction. The allowed moves for each field
are `JOB_STATUS_TRANSITIONS` and `BOOKING_STATUS_TRANSITIONS` in
`packages/core/src/constants.ts`. Before arrival the booking owns its own
status; cancel paths cancel both.

Not yet enforced: other booking writers (holds, webhooks, cancels, the missed
sweep) set booking status directly. Next step is to route them through
`isBookingTransition` and add a check that flags a raw `status:` write to
`bookings`.

## Contract version and the update gate

`API_VERSION` and `MIN_CLIENT_API_VERSION` live in
`packages/core/src/api-version.ts`. The backend reports them from the
public, read-only callable `getBackendInfo`. Customer and studio show a reload
banner and admin shows a reload notice when their build is older than the
minimum. Any error, including a backend without `getBackendInfo`, leaves the
app working.

How to use it: bump `API_VERSION` in the pull request that breaks an older
app's calls. After functions and apps are live, raise
`MIN_CLIENT_API_VERSION` in a follow-up and deploy functions.

## Still open (with the file that shows it)

- Two invoice stores: `invoices` and `visitInvoices` are both written and read
  (`functions/src/lib/visit-billing.ts`, `functions/src/functions/office/getAccountantMoney.ts`).
  Needs an owner decision on which is authoritative before any move.
- Tamper-evident history for money, invoices and status: audit entries are
  append-only by rules, but nothing proves an entry was not changed. Plan: a
  hash chain per tenant over `auditLog` with a daily read-only verifier.
- Document owner fields are not yet listed per collection in the registry.
- File naming is mixed (camelCase function files, kebab-case libs); frozen in
  `docs/standards/naming.md`, renamed only behind compatibility.
