// Shared helpers for the repository checks (scripts/checks/run.mjs).
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

let tracked;
export function trackedFiles() {
  tracked ??= execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
    .split("\0").filter(Boolean);
  return tracked;
}

const cache = new Map();
export function read(path) {
  if (!cache.has(path)) {
    try { cache.set(path, readFileSync(path, "utf8")); } catch { cache.set(path, ""); }
  }
  return cache.get(path);
}

export const isTest = (p) => /(^|\/)(test|tests|__tests__|e2e)\//.test(p) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(p) || /\.emulator\.test\./.test(p);
export const isCode = (p) => /\.(ts|tsx|mjs|cjs|js|jsx)$/.test(p) && !p.endsWith(".d.ts");

// Source files that ship in a surface or the backend (not tests, not generated).
export function productSources() {
  return trackedFiles().filter((p) => isCode(p) && !isTest(p) && /^(apps\/[^/]+\/src|packages\/[^/]+\/src|functions\/src)\//.test(p));
}
