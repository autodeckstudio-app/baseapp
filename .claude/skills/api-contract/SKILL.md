---
name: api-contract
description: Regenerate the shared request and response types and list every call site that broke.
---
1. Regenerate the shared contract types from functions/src/schemas.
2. Run pnpm typecheck across all apps and functions.
3. List every call site that broke, file by file, with the fix needed.
4. Stop. Do not fix anything until the owner says go.
