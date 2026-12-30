# What is enforced, and how

`pnpm verify` runs `pnpm checks` (scripts/checks/run.mjs) and then lint,
typecheck, test and build. CI runs the same command. `docker compose run --rm
check` runs it inside the local stack image, plus the emulator suite.

| Rule | Check | Notes |
| --- | --- | --- |
| Containers match deploy versions | `container-versions` | Dockerfile vs functions runtime, packageManager, CI |
| Local never touches live | `local-never-live` | Plus the runtime guard in scripts/lib/local-emulator-env.mjs and apps/customer/app.config.ts |
| Nothing unused at the root | `root-files` | Allowlist in the check |
| Naming convention | `naming`, `env-names`, `branch-name` | See naming.md |
| Every collection is in the map | `collections` | Registry: packages/database/src/collections.ts |
| Names come from the registry | `raw-collection-literals` | |
| Every composite query has an index | `functions/src/test/unit/query-indexes.test.ts` | Static: skips queries built from variables |
| Rules tested per role | `rules-role-tests` | Matrix: functions/src/test/qa/qa-roles-matrix.emulator.test.ts |
| Shared types not redeclared | `shared-types` | Against exports of packages/core |
| No orphan or copied files | `orphans-and-duplicates` | Orphans by import name; copies by identical content |
| No emoji, arrows or em dashes in copy | `copy-glyphs` | The site has its own guard |
| One brand | `brand-tokens` | No raw hex or font names in apps/ |
| One set of sizes | `four-sizes` | Text 24, 16, 14 or 12; spacing in steps of 8, 4 for a tight gap |

A finding that existed when a check was added is listed in
`scripts/checks/baseline.json`. A check fails on a new finding and on a listed
finding that is fixed but still listed, so the list only shrinks.

## Not enforceable by a check yet

| Rule | Why | What it needs |
| --- | --- | --- |
| Commit message form | CI sees the PR, not each commit's intent | A commit-msg hook (local) or a PR title check |
| One idea, one word | Synonyms cannot be found by pattern | A banned-words list per layer, added as words are agreed |
| Queries built from variables | The collection or field is only known at runtime | Route every query through typed helpers in @autodeck/database |
| History not edited after the fact | Needs a hash chain written by the backend | Phase 5: audit and ledger hash chain plus a nightly verifier |
| Screens open at 360px | Needs a running stack | `pnpm qa:smoke` covers load checks; full visual review stays manual |
