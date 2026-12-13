// Every collection the code touches is declared in the collection registry.
import { productSources, read } from "./lib.mjs";

export function registeredCollections() {
  const src = read("packages/database/src/collections.ts");
  const names = new Set();
  for (const m of src.matchAll(/=>\s*[`"]([^`"]+)[`"]/g)) {
    for (const seg of m[1].split("/")) if (!seg.startsWith("${")) names.add(seg);
  }
  return names;
}

export function usedCollections() {
  const used = new Map();
  const add = (name, p) => { if (!used.has(name)) used.set(name, new Set()); used.get(name).add(p); };
  for (const p of productSources()) {
    if (p.startsWith("packages/database/src/collections")) continue;
    const src = read(p);
    for (const m of src.matchAll(/\bcollection(?:Group)?\(\s*(?:[A-Za-z_$][\w$.]*\s*,\s*)?["'`]([A-Za-z][A-Za-z0-9_]*)["'`]/g)) add(m[1], p);
    for (const m of src.matchAll(/\.collection\(\s*["'`]([A-Za-z][A-Za-z0-9_]*)["'`]/g)) add(m[1], p);
    for (const m of src.matchAll(/\bdoc\(\s*[A-Za-z_$][\w$.]*\s*,\s*["'`]([A-Za-z][A-Za-z0-9_]*)["'`]/g)) add(m[1], p);
    for (const m of src.matchAll(/\.doc\(\s*["'`]([A-Za-z][A-Za-z0-9_]*)\//g)) add(m[1], p);
  }
  return used;
}

export default {
  name: "collections",
  rule: "Declare every Firestore collection and subcollection in packages/database/src/collections.ts before using it.",
  run() {
    const reg = registeredCollections();
    return [...usedCollections().keys()].filter((n) => !reg.has(n)).map((n) => `collection ${n}`);
  },
};
