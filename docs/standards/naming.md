# Naming convention

One page. Enforced by `pnpm checks` (scripts/checks/). Names that broke a rule
when the check was added are listed in `scripts/checks/baseline.json` for
renaming; the list can only shrink.

## Rules

1. A name says what the thing is. A reader should not need to open the file.
2. One idea has one word in every layer: collection, field, function, screen
   code and docs. The words are in the glossary below.
3. No abbreviation unless it is in the glossary.
4. Plural means a collection or a list. Singular means one document or one type.
5. No two names in one folder may differ only by case or a trailing number.

## By kind

| Kind | Form | Example |
| --- | --- | --- |
| Folder | kebab-case | `services-experience/` |
| File exporting one component, hook or Cloud Function | that export's exact name | `BookingCard.tsx`, `useAuth.ts`, `advanceJobStatus.ts` |
| Any other file | kebab-case | `visit-billing.ts` |
| Test | the tested file's name plus `.test` | `BookingCard.render.test.tsx` |
| Route file | the router's form | `(tabs)/index.tsx`, `[id].tsx`, `page.tsx` |
| React component, type | PascalCase | `CarVisit` |
| Function, variable, field | camelCase | `scheduledAt` |
| Hook | `use` + PascalCase | `useCustomerHome` |
| Cloud Function | camelCase, verb first | `createBooking`, `listPublicCarListings` |
| Firestore collection | camelCase plural | `bookings`, `visitInvoices` |
| Subcollection | camelCase plural, declared in the registry | `vehicles/{id}/protections` |
| Storage path segment | the matching collection name | `{tenantId}/vehicles/{vehicleId}/` |
| Environment variable | UPPER_SNAKE_CASE; client-visible ones start `EXPO_PUBLIC_`, `NEXT_PUBLIC_` or `PUBLIC_` | `LOCAL_PROJECT_ID` |
| Package | `@autodeck/<kebab>` | `@autodeck/database` |
| Branch | `<type>/<kebab>`; type is feat, fix, chore, docs, refactor, test or claude | `fix/paid-invoice-status` |
| Commit | `type(scope): what changed`, body says why | `fix(billing): mark invoice paid` |

## Glossary: one idea, one word

| Word | Means | Not |
| --- | --- | --- |
| booking | A customer's reserved slot | appointment, reservation, order |
| job | The work on one service for one car | task, work order |
| visit | One trip of a car to the studio, grouping its jobs (`carVisits`) | trip |
| vehicle | The car record in code and data | car (code) |
| car | The vehicle in customer copy only | vehicle (copy) |
| invoice | The tax document issued for money owed | bill (new code) |
| payment | Money received through the provider | |
| receipt | Money received in cash at the studio | |
| approval | A customer's yes to added work or price | consent |
| quote | A priced proposal before work is agreed | estimate |
| customer | A person who books | user, client |
| staff | Studio floor employee (`studio` role) | worker |
| employee | The staff record (`employees`) | member |
| membership | A customer's paid plan | club (code), subscription |

## Known exceptions, frozen

Stored names are not renamed: renaming live data needs a migration with no
benefit to customers. These stay as they are and new code must not copy them:

- `visitBills`, `visitBillHeads` use "bill" for what new code calls an invoice.
- `carVisits` uses "car" where code says vehicle.
- `auditLog`, `studioConfig`, `inventoryTxns` are singular or abbreviated.

Cloud Function renames are listed, not done: a rename is a new deploy plus a
delete on live, which only the owner runs.
