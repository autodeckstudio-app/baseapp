#!/usr/bin/env node
// Prints the Cloud Run name (lowercase) of every callable the apps can reach: each `onCall` that functions/src/index.ts
// exports, plus the reviewed names in public-callables.manifest. Read from the code, so a new one is never forgotten:
// setPayLater was missing from the hand-kept list and stayed closed on live until the owner tapped it (29 Dec 2026).
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), src = join(here, "../functions/src");
const files = readdirSync(join(src, "functions"), { recursive: true }).map(String).filter((f) => f.endsWith(".ts"));
const callables = files.flatMap((f) => [...readFileSync(join(src, "functions", f), "utf8").matchAll(/export const (\w+)\s*(?::[^=]+)?=\s*onCall\b/g)].map((m) => m[1]));
const index = readFileSync(join(src, "index.ts"), "utf8");
const exported = callables.filter((n) => new RegExp(`\\b${n}\\b`).test(index)).map((n) => n.toLowerCase());
const reviewed = readFileSync(join(here, "public-callables.manifest"), "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
console.log([...new Set([...exported, ...reviewed])].sort().join("\n"));
