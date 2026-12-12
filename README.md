# AutoDeck

AutoDeck is one automotive service ecosystem with one brand, one Firebase backend and role-based experiences.

## Product surfaces

- **AutoDeck mobile app** - customer and studio-staff experiences selected by authenticated role. The repository currently contains separate `apps/customer` and `apps/studio` Expo shells; unifying them into one distributable app is the next architecture milestone.
- **AutoDeck Admin** - a Next.js web application for business configuration and operational control.
- **AutoDeck backend** - Firebase Auth, Firestore, Storage, Cloud Functions and security rules shared by every surface.

## Current implementation

This is an active implementation, not an empty scaffold. The main branch includes:

- customer authentication, vehicles, catalogue, bookings, approvals, payments, memberships, notifications, inspections and warranty/protection flows;
- studio job queue, job lifecycle, bay board, calendar, walk-ins and customer/vehicle lookup;
- admin dashboards and management for bookings, jobs, customers, vehicles, invoices, payments, memberships, services, staff, studio settings and audit records;
- hardened multi-tenant Cloud Functions, Firestore rules, storage rules and emulator test suites.

See [`docs/21-current-implementation-status.md`](docs/21-current-implementation-status.md) for the evidence-based status and known gaps. The earlier phase plans remain useful as scope history, but unchecked boxes in those documents are not a live status tracker.

## Architecture direction

`main` is the source of truth. Automodz is a product and design reference; its legacy server architecture should not be merged into AutoDeck. Experience work should be ported or rebuilt on the AutoDeck domain and backend.

The remote `feature/autodeck-phase1` branch is a divergent NestJS-era implementation. Do not merge it wholesale.

## Run everything (one command)

Needs only Docker.

```bash
docker compose up --build
```

This builds one image (Node 22 like the Cloud Functions runtime, pnpm 9.15,
firebase-tools 13, Java 21), starts the auth, firestore, functions and storage
emulators, seeds the ZZ-QA test data and serves:

| Surface | URL |
| --- | --- |
| Customer | http://localhost:8081 |
| Studio | http://localhost:8082 |
| Admin | http://localhost:3001 |
| Site | http://localhost:4321 |
| Emulator UI | http://localhost:4000 |

Sign in on the Auth emulator page as `zzqa-cust-a`, `zzqa-cust-b`, `zzqa-staff`
or `zzqa-admin`. The only setting is `LOCAL_PROJECT_ID` in `.env` (see
`.env.example`); it must start with `demo-`, so a local run cannot reach a live
Firebase project.

## Checks (same command locally and in CI)

```bash
pnpm verify                     # on your machine
docker compose run --rm check   # inside the same image, plus the emulator suite
```

## Environments

| Name | Firebase project | Notes |
| --- | --- | --- |
| Local | `demo-autodeck-qa` | Emulators only. Default in `.firebaserc`. |
| Live | `autodeck-studio` | `main` on Vercel. Functions are deployed by the owner by hand. |

There is no staging project. See `CLAUDE.md` for branches, deploy order and rules.

## Without Docker

Node 22, pnpm 9.15, Java 21 and firebase-tools 13, then `pnpm install
--frozen-lockfile` and `node scripts/local-stack.mjs up`. See `LOCAL-DEV.md`.

## Delivery rule

Changes land through reviewable pull requests. CI validates formatting, lint, types, unit tests and production builds. Emulator integration tests remain a separate environment-dependent gate.
