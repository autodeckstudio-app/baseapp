# AutoDeck — engineering rules

AutoDeck is a car care studio in Ahmedabad (PPF, ceramic, detailing, washing,
garage, modifications) with its own software. This repository is the live
product, not a scaffold.

## What is here

| Part | Folder | Tech | Ships as |
| --- | --- | --- | --- |
| Customer app | `apps/customer` | Expo (React Native + web) | Web app on Vercel (app.autodeck.in) |
| Studio floor app | `apps/studio` | Expo | Web app on Vercel |
| Admin | `apps/admin` | Next.js | Web app on Vercel |
| Public site | `apps/site` | Static | Vercel (autodeck.in) |
| Backend | `functions` | Firebase Cloud Functions (asia-south1) | Firebase project `autodeck-studio` |
| Car picture maker | `functions-pictures` | One Cloud Function, own package and lockfile (its README) | Firebase project `autodeck-studio` |
| Shared code | `packages/*` | TypeScript | Bundled into the above |

Native iOS and Android store builds are a later decision. Today every app
ships as a web app.

## Branches

`main` is the only long-lived branch. `staging` is retired (12 Dec 2026).

- `main` is live. Vercel builds each app from it; the owner promotes each new
  deployment in the Vercel UI.
- Flow: branch from `main` (`fix/...`, `feat/...`), open a pull request into
  `main`, CI must pass, check the change on the emulator and the Vercel
  preview, the owner merges.
- Delete the work branch after it merges.

Never push straight to `main`. Never add branch-specific rules to
`scripts/vercel-ignore.sh`; that per-branch release fencing is retired.

## Environments

| Name | Firebase project | Who uses it |
| --- | --- | --- |
| Local | `demo-autodeck-qa` (emulator only, `.firebaserc` default) | Every agent session, tests, the Docker stack |
| Live | `autodeck-studio` (`.firebaserc` alias `live`) | Customers and staff |

There is no separate staging Firebase project yet. EAS development and
preview builds point at the emulator; only the EAS production profile may use
the live project, and `apps/customer/app.config.ts` fails the build otherwise.
An agent session never changes the live project: `.claude/hooks/block-live-firebase.sh`
denies any Firebase deploy or delete that is not scoped to a `demo-*` project.

## Deploying the backend

Vercel deploys apps; it does not deploy Cloud Functions. Functions are
deployed by hand, and the order matters:

1. Deploy functions (and rules or indexes if they changed) from the commit
   being released.
2. Then release the apps (merge into `main` and promote in Vercel).

Apps may call server fields that only the new functions accept (schemas are
`.strict()`), so apps before functions breaks live screens.

After a backend deploy, tag the commit `deployed-functions` and push the tag.
Follow `docs/PAYMENTS-DEPLOY.md` for any payment change.

## Checks before any merge

```bash
pnpm install --frozen-lockfile
pnpm verify   # repository checks (scripts/checks), then lint, typecheck, test, build
```

CI also runs the Firebase emulator suite (`pnpm --filter functions test:emulator`).
A pull request merges only when all of it is green.

## Roles and sign-in

Three roles only (ADR-014): `customer` (Google), `studio` (mobile + 4-digit PIN
set on the Admin Team page), `admin` (the owner's Google account only). Do not
add roles.

## Non-negotiables

- Business-critical writes go through Cloud Functions. Firestore and Storage
  rules deny direct client writes to operational data.
- Every important operational change is audit-logged.
- Prices, taxes and money are computed on the server only, in paise as
  integers.
- No secrets in the repo or in chat. Keys live in Firebase Secret Manager.
- Do not copy GoMechanic's visual identity or implementation.

## Working principles

- Finish complete customer journeys before adding new surface area.
- Do not overwrite work that is live: check what is deployed before replacing
  a function.
- Prefer small pull requests with tests over large batches.
- When a requirement conflicts with these rules, say so and recommend the
  better option before building.

Local setup: `docker compose up --build` (README). Standards: `docs/standards/` (screens: `design-rules.md`). Product and status history: `docs/`.

## Hard rules for agent sessions

1. Never run `firebase deploy`, `functions:delete` or `firestore:delete` against a real project.
2. Never change `firestore.rules`, `storage.rules` or `firestore.indexes.json`
   without showing the diff in plain English first (`/rules-diff`).
3. Never add a paid service, plan or trial.
4. Change a request or response shape in `functions/src/schemas` first, then the apps.

## Definition of done

- The checks above pass.
- The changed screen was opened in a real browser at 360px width.
- A pull request is open with a summary, a test note and a screenshot.

## Audience

Indian customers on mid-range Android phones and 4G. Budget for slow devices
and patchy networks: no heavy animation, no oversized images, offline-tolerant
screens.
