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
| Shared code | `packages/*` | TypeScript | Bundled into the above |

Native iOS and Android store builds are a later decision. Today every app
ships as a web app.

## Branches

There are two long-lived branches. Nothing else lives longer than a pull
request.

- `main` is live. Vercel builds the apps from it automatically.
- `staging` is the test copy. All work merges here first.

Flow:

1. Branch from `staging` with a short name (`fix/...`, `feat/...`).
2. Open a pull request into `staging`. CI must pass.
3. Check the change on the staging preview.
4. Release: one pull request from `staging` into `main`.
5. Urgent live fix: branch from `main`, merge into `main`, then merge `main`
   back into `staging`.
6. Delete the work branch after it merges.

Never push straight to `main` or `staging`. Never add branch-specific rules to
`scripts/vercel-ignore.sh`; that per-branch release fencing is retired.

## Deploying the backend

Vercel deploys apps; it does not deploy Cloud Functions. Functions are
deployed by hand, and the order matters:

1. Deploy functions (and rules or indexes if they changed) from the commit
   being released.
2. Then release the apps (merge `staging` into `main`).

Apps may call server fields that only the new functions accept (schemas are
`.strict()`), so apps before functions breaks live screens.

After a backend deploy, tag the commit `deployed-functions` and push the tag.
Follow `docs/PAYMENTS-DEPLOY.md` for any payment change.

## Checks before any merge

```bash
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

CI also runs the Firebase emulator suite (`pnpm --filter functions test:emulator`).
A pull request merges only when all of it is green.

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

Local setup: see `LOCAL-DEV.md`. Product and status history: `docs/`.
