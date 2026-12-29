#!/usr/bin/env node
// AutoDeck QA in one command.
//
//   pnpm qa            full run: contract checks, every QA backend suite plus the
//                      existing emulator suite, then the browser tests of all three
//                      apps against the emulators with ZZ-QA seed data
//   pnpm qa:smoke      quick check before a release (about 5 minutes): contract
//                      checks, the cross-app scenario, quote-on-request and roles,
//                      and the browser load checks
//   pnpm qa:journeys   twelve whole journeys, customer to team to Office and back, on a
//                      phone. A run of its own: the store is open here (live keeps it
//                      closed, and the other browser run proves that) and a stand-in
//                      answers for the payment company
//   pnpm qa:live       read-only checks on the live apps (no emulators; nothing is
//                      changed on live: writes are blocked in the browser)
//
// Emulators only, demo- project id: nothing here can reach a live Firebase project.
// Needs Java 21 and firebase-tools 13 (set FIREBASE_BIN, or it uses npx).
// Results: functions/qa-results/*.json and qa/report/index.html (with a video and a
// screenshot for every failed browser test).
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { LOCAL_PROJECT_ID, assertLocalProject, serverEmulatorEnv, appEmulatorEnv, inertFunctionsEnvFiles } from "./lib/local-emulator-env.mjs";

const mode = process.argv[2] ?? "full";
const PROJECT = assertLocalProject(LOCAL_PROJECT_ID);
const FIREBASE = process.env.FIREBASE_BIN ? [process.env.FIREBASE_BIN] : ["npx", "-y", "firebase-tools@13"];
/** What only the journeys run needs, for the functions emulator and the apps alike. */
const JOURNEYS_ENV = { QA_RUN: "journeys", STORE_RELEASE_ENABLED: "true", EXPO_PUBLIC_STORE_RELEASE_ENABLED: "true", NODE_OPTIONS: `--require ${resolve("scripts/lib/razorpay-stand-in.cjs")}` };
const results = [];

function step(name, cmd, args, opts = {}) {
  console.log(`\n=== ${name}\n$ ${[cmd, ...args].join(" ")}`);
  const r = spawnSync(cmd, args, { stdio: "inherit", shell: false, ...opts, env: { ...process.env, ...(opts.env ?? {}) } });
  results.push({ name, ok: r.status === 0 });
  return r.status === 0;
}
const emulatorsExec = (only, inner) => [...FIREBASE.slice(1), "emulators:exec", "--only", only, "--project", PROJECT, inner];

function prepareFunctionsEnv() {
  for (const [file, text] of Object.entries(inertFunctionsEnvFiles(PROJECT))) writeFileSync(file, text);
}

if (mode === "prepare-env") {
  prepareFunctionsEnv();
  process.exit(0);
}

if (mode === "live") {
  const ok = step("Live read-only browser checks", "pnpm", ["exec", "playwright", "test", "-c", "qa/playwright.config.ts"], { env: { QA_TARGET: "live" } });
  process.exit(ok ? 0 : 1);
}

if (mode === "e2e-inner") {
  // Runs inside emulators:exec with auth, firestore, functions and storage up.
  const env = { ...process.env, ...serverEmulatorEnv(PROJECT) };
  const seed = spawnSync("pnpm", ["--filter", "@autodeck/functions", "exec", "tsx", "src/test/qa/qa-seed-e2e.ts"], { env, encoding: "utf8" });
  process.stdout.write(seed.stdout ?? "");
  process.stderr.write(seed.stderr ?? "");
  if (seed.status !== 0) process.exit(1);
  mkdirSync("qa", { recursive: true });
  writeFileSync("qa/.seed.json", seed.stdout.trim().split("\n").pop());

  // EXPO_OFFLINE and EXPO_NO_DEPENDENCY_VALIDATION: Expo's start-up otherwise fetches package versions from
  // expo.dev, and a blank or cut-off reply crashed an app's start in CI (21-22 Dec). The browser tests need no
  // network check.
  // Admin belongs to the owner's email only (ADR-014). On the emulator the seeded ZZ-QA admin stands in for the owner.
  const qaOwner = JSON.parse(readFileSync("qa/.seed.json", "utf8")).users.admin.email;
  const appEnv = { ...env, CI: "1", EXPO_OFFLINE: "1", EXPO_NO_DEPENDENCY_VALIDATION: "1", AUTODECK_OWNER_EMAIL: qaOwner, ...appEmulatorEnv("127.0.0.1", PROJECT) };
  const apps = [
    ["customer", "apps/customer", ["exec", "expo", "start", "--web", "--port", "8081"], 8081],
    ["studio", "apps/studio", ["exec", "expo", "start", "--web", "--port", "8082"], 8082],
    // Admin runs as a production build, as it does live. `next dev` compiled each screen on first visit and,
    // once the 360px walk had opened every screen, stopped answering mid-run in CI (Price changes hang, Dec 2026).
    ["admin", "apps/admin", ["exec", "sh", "-c", "next build && next start -p 3001"], 3001],
  ];
  const procs = apps.map(([name, cwd, args]) => {
    // Each in a process group of its own, so the server a command starts is closed with it and never blocks the next run.
    const p = spawn("pnpm", args, { cwd, env: appEnv, stdio: ["ignore", "pipe", "pipe"], detached: true });
    p.stdout.on("data", (d) => process.stdout.write(`[${name}] ${d}`));
    p.stderr.on("data", (d) => process.stderr.write(`[${name}] ${d}`));
    return p;
  });
  const closeApps = () => { for (const p of procs) { try { process.kill(-p.pid, "SIGTERM"); } catch { /* already closed */ } } };
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { closeApps(); process.exit(1); });
  const up = async (port) => { for (let i = 0; i < 180; i++) { try { const r = await fetch(`http://127.0.0.1:${port}/`); if (r.status < 500) return true; } catch {} await sleep(2000); } return false; };
  const ready = await Promise.all(apps.map(([, , , port]) => up(port)));
  let ok = ready.every(Boolean);
  if (!ok) console.error("An app did not start:", apps.map(([n], i) => `${n}=${ready[i]}`).join(" "));
  if (ok) {
    // QA_GREP runs one group only, e.g. QA_GREP="360px walk" for the launch walk.
    const grep = process.env.QA_SMOKE === "1" ? ["--grep", "loads and settles"] : process.env.QA_GREP ? ["--grep", process.env.QA_GREP] : [];
    // Async on purpose: a spawnSync here blocks this process, so the apps' log lines written during the tests
    // never reach the CI log. Keeping them is how we find why the admin "Price changes" check times out at
    // random (22 Dec): until now the admin log stopped at "Compiled /login".
    const code = await new Promise((resolve) => {
      const r = spawn("pnpm", ["exec", "playwright", "test", "-c", "qa/playwright.config.ts", ...grep], { stdio: "inherit", env: { ...appEnv, QA_SEED_FILE: "qa/.seed.json" } });
      r.on("error", () => resolve(1));
      r.on("exit", (c) => resolve(c ?? 1));
    });
    ok = code === 0;
  }
  closeApps();
  process.exit(ok ? 0 : 1);
}

if (mode === "journeys") {
  prepareFunctionsEnv();
  step("Build functions for the functions emulator", "pnpm", ["--filter", "@autodeck/functions", "build"]);
  const ok = step("Twelve whole journeys on a phone", FIREBASE[0], emulatorsExec("auth,firestore,functions,storage", "node scripts/qa.mjs e2e-inner"), { env: { GCLOUD_PROJECT: PROJECT, ...JOURNEYS_ENV } });
  process.exit(ok ? 0 : 1);
}

const smoke = mode === "smoke";
mkdirSync("functions/qa-results", { recursive: true });

step("Cross-app contract checks (no emulator)", "pnpm", ["--filter", "@autodeck/functions", "exec", "vitest", "run", "src/test/unit/qa-cross-app-contract.test.ts"]);

const qaFiles = smoke
  ? ["src/test/qa/qa-admin-to-studio.emulator.test.ts", "src/test/qa/qa-quote-on-request.emulator.test.ts", "src/test/qa/qa-roles-matrix.emulator.test.ts"]
  : ["src/test/qa"];
step(
  smoke ? "QA backend smoke suites (emulators)" : "QA backend suites (emulators)",
  FIREBASE[0],
  emulatorsExec("auth,firestore,storage", `pnpm --filter @autodeck/functions exec vitest run --config vitest.emulator.config.ts --reporter=default --reporter=json --outputFile=qa-results/backend.json ${qaFiles.join(" ")}`),
  { env: { GCLOUD_PROJECT: PROJECT } },
);
if (!smoke) {
  step(
    "Existing emulator suite (all functions and rules)",
    FIREBASE[0],
    emulatorsExec("auth,firestore,storage", "pnpm --filter @autodeck/functions exec vitest run --config vitest.emulator.config.ts --reporter=default --reporter=json --outputFile=qa-results/existing.json --exclude 'src/test/qa/**'"),
    { env: { GCLOUD_PROJECT: PROJECT } },
  );
}

prepareFunctionsEnv();
if (!existsSync("functions/lib/index.js") || process.env.QA_REBUILD !== "0") step("Build functions for the functions emulator", "pnpm", ["--filter", "@autodeck/functions", "build"]);
step(
  smoke ? "Browser smoke: three apps at phone and desktop width" : "Browser tests: three apps at phone and desktop width",
  FIREBASE[0],
  emulatorsExec("auth,firestore,functions,storage", "node scripts/qa.mjs e2e-inner"),
  { env: { GCLOUD_PROJECT: PROJECT, QA_SMOKE: smoke ? "1" : "0" } },
);

console.log("\n=== QA summary");
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}`);
console.log("Reports: functions/qa-results/*.json, qa/report/index.html");
process.exit(results.every((r) => r.ok) ? 0 : 1);
