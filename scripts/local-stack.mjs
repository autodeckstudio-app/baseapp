#!/usr/bin/env node
// The whole AutoDeck stack on one machine, on the Firebase emulators only.
//
//   docker compose up                          (runs: node scripts/local-stack.mjs up)
//   docker compose run --rm check              (runs: node scripts/local-stack.mjs check)
//
// up:    builds functions, starts the auth, firestore, functions and storage
//        emulators, seeds the ZZ-QA test data, then serves
//          customer http://localhost:8081   studio http://localhost:8082
//          admin    http://localhost:3001   site   http://localhost:4321
//          emulator UI http://localhost:4000
// check: runs pnpm verify, then the emulator test suite.
//
// The project id must start with demo- (scripts/lib/local-emulator-env.mjs), so
// nothing here can reach a live Firebase project.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { LOCAL_PROJECT_ID, EMULATOR_PORTS, assertLocalProject, serverEmulatorEnv, appEmulatorEnv, inertFunctionsEnvFiles } from "./lib/local-emulator-env.mjs";

const mode = process.argv[2] ?? "up";
const PROJECT = assertLocalProject(LOCAL_PROJECT_ID);
const FIREBASE_BIN = process.env.FIREBASE_BIN ?? "firebase";
const LOCAL_FIREBASE_CONFIG = ".firebase.local-stack.json";
const children = [];

function run(name, cmd, args, env = {}) {
  console.log(`\n=== ${name}\n$ ${[cmd, ...args].join(" ")}`);
  const r = spawnSync(cmd, args, { stdio: "inherit", env: { ...process.env, ...env } });
  if (r.status !== 0) {
    console.error(`FAIL: ${name}`);
    stopAll(1);
  }
}

function start(name, cmd, args, opts = {}) {
  const p = spawn(cmd, args, { cwd: opts.cwd, env: { ...process.env, ...(opts.env ?? {}) }, stdio: ["ignore", "pipe", "pipe"] });
  const tag = `[${name}] `;
  const pipe = (stream, out) => {
    let buf = "";
    stream.on("data", (d) => {
      buf += d;
      const lines = buf.split("\n");
      buf = lines.pop() ?? "";
      for (const l of lines) out.write(tag + l + "\n");
    });
  };
  pipe(p.stdout, process.stdout);
  pipe(p.stderr, process.stderr);
  p.on("exit", (code) => console.log(`${tag}exited (${code})`));
  children.push(p);
  return p;
}

function stopAll(code = 0) {
  for (const p of children) p.kill("SIGTERM");
  setTimeout(() => process.exit(code), 1000);
}
process.on("SIGINT", () => stopAll(0));
process.on("SIGTERM", () => stopAll(0));

async function waitForPort(port, label, tries = 240) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/`);
      if (r.status < 500) return;
    } catch {}
    await sleep(1000);
  }
  console.error(`${label} did not answer on port ${port}`);
  stopAll(1);
}

// The checked-in firebase.json binds the emulators to 127.0.0.1. In a container
// they must listen on every interface so the host browser can reach them.
function writeLocalFirebaseConfig() {
  const config = JSON.parse(readFileSync("firebase.json", "utf8"));
  for (const key of ["auth", "functions", "firestore", "storage", "ui"]) {
    config.emulators[key] = { ...(config.emulators[key] ?? {}), host: "0.0.0.0", port: EMULATOR_PORTS[key] };
  }
  writeFileSync(LOCAL_FIREBASE_CONFIG, JSON.stringify(config, null, 2));
}

function prepareFunctionsEnv() {
  for (const [file, text] of Object.entries(inertFunctionsEnvFiles(PROJECT))) writeFileSync(file, text);
}

if (mode === "check") {
  prepareFunctionsEnv();
  run("Repository checks", "pnpm", ["verify"]);
  run("Emulator test suite", FIREBASE_BIN, [
    "emulators:exec", "--only", "auth,firestore,storage", "--project", PROJECT,
    "pnpm --filter @autodeck/functions test:emulator",
  ], { GCLOUD_PROJECT: PROJECT });
  console.log("\nAll checks passed.");
  process.exit(0);
}

if (mode !== "up") {
  console.error(`Unknown mode "${mode}". Use "up" or "check".`);
  process.exit(2);
}

const serverEnv = serverEmulatorEnv(PROJECT);
const browserHost = process.env.LOCAL_BROWSER_HOST ?? "localhost";
const appEnv = { ...serverEnv, CI: "1", ...appEmulatorEnv(browserHost, PROJECT) };

prepareFunctionsEnv();
writeLocalFirebaseConfig();
run("Build functions and the packages they use", "pnpm", ["turbo", "build", "--filter=@autodeck/functions"]);

start("emulators", FIREBASE_BIN, [
  "emulators:start", "--project", PROJECT, "--config", LOCAL_FIREBASE_CONFIG,
  "--only", "auth,firestore,functions,storage,ui",
], { env: { GCLOUD_PROJECT: PROJECT } });
await waitForPort(EMULATOR_PORTS.firestore, "Firestore emulator");
await waitForPort(EMULATOR_PORTS.auth, "Auth emulator");
await waitForPort(EMULATOR_PORTS.functions, "Functions emulator");
await waitForPort(EMULATOR_PORTS.ui, "Emulator UI");

console.log("\n=== Seeding ZZ-QA test data");
const seed = spawnSync("pnpm", ["--filter", "@autodeck/functions", "exec", "tsx", "src/test/qa/qa-seed-e2e.ts"], { env: { ...process.env, ...serverEnv }, encoding: "utf8" });
process.stdout.write(seed.stdout ?? "");
process.stderr.write(seed.stderr ?? "");
if (seed.status !== 0) {
  console.error("FAIL: seed");
  stopAll(1);
} else {
  mkdirSync("qa", { recursive: true });
  writeFileSync("qa/.seed.json", (seed.stdout ?? "").trim().split("\n").pop() ?? "{}");
}

const surfaces = [
  { name: "customer", cwd: "apps/customer", args: ["exec", "expo", "start", "--web", "--port", "8081"], port: 8081 },
  { name: "studio", cwd: "apps/studio", args: ["exec", "expo", "start", "--web", "--port", "8082"], port: 8082 },
  { name: "admin", cwd: "apps/admin", args: ["exec", "next", "dev", "-H", "0.0.0.0", "-p", "3001"], port: 3001 },
  { name: "site", cwd: "apps/site", args: ["exec", "astro", "dev", "--host", "0.0.0.0", "--port", "4321"], port: 4321 },
];
for (const s of surfaces) start(s.name, "pnpm", s.args, { cwd: s.cwd, env: appEnv });
await Promise.all(surfaces.map((s) => waitForPort(s.port, s.name, 600)));

console.log(`
AutoDeck local stack is up (project ${PROJECT}, emulators only).
  customer     http://localhost:8081
  studio       http://localhost:8082
  admin        http://localhost:3001
  site         http://localhost:4321
  emulator UI  http://localhost:4000
Test sign-ins (Auth emulator Google page): zzqa-admin, zzqa-staff, zzqa-cust-a, zzqa-cust-b.
Ctrl-C stops everything.`);
