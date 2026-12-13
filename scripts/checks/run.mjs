#!/usr/bin/env node
// Repository checks that enforce the standards in docs/standards/. Part of `pnpm verify`.
//
//   node scripts/checks/run.mjs                    run every check
//   node scripts/checks/run.mjs collections        run one check
//   node scripts/checks/run.mjs --write-baseline   accept today's findings (review the diff!)
//
// Each check returns a list of findings. Findings that existed when a check was
// introduced live in scripts/checks/baseline.json and are listed for fixing.
// A check fails on any new finding, and also on a baseline entry that no longer
// occurs, so the baseline can only shrink.
import { readFileSync, writeFileSync } from "node:fs";
import { checks } from "./index.mjs";

const args = process.argv.slice(2);
const write = args.includes("--write-baseline");
const only = args.filter((a) => !a.startsWith("--"));
const BASELINE = new URL("./baseline.json", import.meta.url);
const baseline = JSON.parse(readFileSync(BASELINE, "utf8"));

let failed = false;
const next = { ...baseline };
for (const check of checks) {
  if (only.length && !only.includes(check.name)) continue;
  const found = [...new Set(await check.run())].sort();
  const accepted = new Set(baseline[check.name] ?? []);
  const fresh = found.filter((f) => !accepted.has(f));
  const fixed = [...accepted].filter((f) => !found.includes(f));
  next[check.name] = found.filter((f) => accepted.has(f) || write);
  if (write) next[check.name] = found;
  const ok = write || (fresh.length === 0 && fixed.length === 0);
  console.log(`${ok ? "PASS" : "FAIL"}  ${check.name}  (${found.length} listed for fixing${fresh.length ? `, ${fresh.length} new` : ""}${fixed.length ? `, ${fixed.length} fixed` : ""})`);
  if (!write) {
    for (const f of fresh.slice(0, 40)) console.log(`        new: ${f}`);
    if (fresh.length > 40) console.log(`        ... and ${fresh.length - 40} more`);
    for (const f of fixed.slice(0, 40)) console.log(`        fixed, remove from scripts/checks/baseline.json: ${f}`);
    if (fresh.length) console.log(`        rule: ${check.rule}`);
  }
  if (!ok) failed = true;
}
if (write) {
  const sorted = Object.fromEntries(Object.keys(next).sort().map((k) => [k, next[k]]));
  writeFileSync(BASELINE, JSON.stringify(sorted, null, 2) + "\n");
  console.log("Baseline written. Review the diff before committing.");
}
process.exit(failed ? 1 : 0);
