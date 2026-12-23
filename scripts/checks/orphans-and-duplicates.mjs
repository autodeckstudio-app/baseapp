// No orphan source files and no copies of the same file across surfaces.
import { createHash } from "node:crypto";
import { productSources, read, trackedFiles, isCode } from "./lib.mjs";

const ENTRY = [/\/src\/app\//, /\/src\/pages\//, /^functions\/src\/index\.ts$/, /\/index\.[cm]?[jt]sx?$/, /\/middleware\.ts$/, /\/instrumentation\.ts$/, /\.config\.[cm]?[jt]s$/, /^apps\/site\/src\/(layouts|scripts)\//, /^functions\/src\/scripts\//];

export default {
  name: "orphans-and-duplicates",
  rule: "Remove a source file nothing imports (git history keeps it), and move a file copied between surfaces into packages/ and import it.",
  run() {
    const out = [];
    const specs = new Set();
    for (const p of trackedFiles().filter((f) => isCode(f) || /\.mts$/.test(f) || /\.(astro|mdx?)$/.test(f))) {
      for (const m of read(p).matchAll(/(?:from\s*|import\s*\(\s*|require\(\s*|import\s+)["'`]([^"'`]+)["'`]/g)) {
        const last = m[1].split("/").at(-1).replace(/\.[cm]?[jt]sx?$/, "");
        specs.add(last);
      }
    }
    for (const p of productSources()) {
      if (ENTRY.some((r) => r.test(p))) continue;
      const stem = p.split("/").at(-1).replace(/\.[cm]?[jt]sx?$/, "");
      if (!specs.has(stem) && !specs.has(stem.replace(/\.(web|native|ios|android)$/, ""))) out.push(`orphan ${p}`);
    }
    const byHash = new Map();
    for (const p of productSources()) {
      const src = read(p);
      if (src.length < 400) continue;
      const h = createHash("sha1").update(src).digest("hex");
      if (!byHash.has(h)) byHash.set(h, []);
      byHash.get(h).push(p);
    }
    for (const paths of byHash.values()) if (paths.length > 1) out.push(`duplicate ${paths.sort().join(" = ")}`);
    return out;
  },
};
