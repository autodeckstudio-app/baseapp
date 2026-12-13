// A type exported by the shared contract is never redeclared inside a surface or the backend.
import { productSources, read, trackedFiles } from "./lib.mjs";
export default {
  name: "shared-types",
  rule: "Import shared types from @autodeck/core instead of declaring a type or interface with the same name.",
  run() {
    const shared = new Set();
    for (const p of trackedFiles().filter((f) => /^packages\/core\/src\/.*\.ts$/.test(f) && !/\.test\./.test(f))) {
      for (const m of read(p).matchAll(/export\s+(?:type|interface)\s+([A-Z][A-Za-z0-9]*)/g)) shared.add(m[1]);
    }
    const out = [];
    for (const p of productSources().filter((f) => !f.startsWith("packages/core/"))) {
      for (const m of read(p).matchAll(/^\s*(?:export\s+)?(?:type|interface)\s+([A-Z][A-Za-z0-9]*)\b/gm)) {
        if (shared.has(m[1])) out.push(`${m[1]} in ${p}`);
      }
    }
    return out;
  },
};
