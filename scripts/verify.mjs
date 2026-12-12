#!/usr/bin/env node
// `pnpm verify`: the one check command, the same locally, in CI and in the
// local stack image. Repository checks first, then lint, typecheck, test and
// build in sequence (site test and build both write apps/site/dist).
//
// Production builds refuse to start without Firebase identifiers. Verify gives
// them inert values (public build-time identifiers, not secrets) unless the
// caller already set them, so builds are checked without any real project.
import { spawnSync } from "node:child_process";

const INERT_BUILD_ENV = {
  NEXT_PUBLIC_FIREBASE_API_KEY: "verify-api-key",
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "verify.invalid",
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-autodeck-verify",
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "verify.invalid",
  NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: "000000000000",
  NEXT_PUBLIC_FIREBASE_APP_ID: "verify-app-id",
  NEXT_PUBLIC_RECAPTCHA_SITE_KEY: "verify-recaptcha-site-key",
};
const env = { ...INERT_BUILD_ENV, ...process.env, TURBO_TELEMETRY_DISABLED: "1" };

const steps = [
  ["Repository checks", "node", ["scripts/checks/run.mjs"]],
  ["Lint", "pnpm", ["turbo", "lint"]],
  ["Typecheck", "pnpm", ["turbo", "typecheck"]],
  ["Test", "pnpm", ["turbo", "test"]],
  ["Build", "pnpm", ["turbo", "build"]],
];
for (const [name, cmd, args] of steps) {
  console.log(`\n=== ${name}`);
  const r = spawnSync(cmd, args, { stdio: "inherit", env });
  if (r.status !== 0) {
    console.error(`\nverify FAILED at: ${name}`);
    process.exit(r.status ?? 1);
  }
}
console.log("\nverify passed.");
