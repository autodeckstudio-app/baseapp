// Collections are named through the registry, not as string literals.
import { usedCollections } from "./collections.mjs";
export default {
  name: "raw-collection-literals",
  rule: "Use COLLECTIONS / SUBCOLLECTIONS from @autodeck/database instead of a string literal collection name.",
  run() {
    const out = [];
    for (const [name, files] of usedCollections()) for (const f of files) out.push(`${name} in ${f}`);
    return out;
  },
};
