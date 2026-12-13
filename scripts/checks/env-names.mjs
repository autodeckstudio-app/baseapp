// Environment variables are UPPER_SNAKE_CASE everywhere.
import { productSources, read, trackedFiles } from "./lib.mjs";
export default {
  name: "env-names",
  rule: "Environment variable names are UPPER_SNAKE_CASE. Client-visible ones start with EXPO_PUBLIC_, NEXT_PUBLIC_ or PUBLIC_.",
  run() {
    const out = new Set();
    const files = [...productSources(), ...trackedFiles().filter((p) => /^scripts\/.*\.mjs$/.test(p))];
    for (const p of files) {
      for (const m of read(p).matchAll(/(?:process\.env|import\.meta\.env)(?:\.([A-Za-z_][A-Za-z0-9_]*)|\[\s*["']([A-Za-z_][A-Za-z0-9_]*)["']\s*\])/g)) {
        const name = m[1] ?? m[2];
        if (!/^[A-Z][A-Z0-9_]*$/.test(name)) out.add(`${name} in ${p}`);
      }
    }
    return [...out];
  },
};
