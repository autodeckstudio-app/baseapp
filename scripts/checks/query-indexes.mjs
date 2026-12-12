// Every composite query the code runs has a backing index in firestore.indexes.json.
//
// Static and partial by design: it reads query(collection(x, "name"), where(...), orderBy(...))
// calls and Admin SDK chains .collection("name").where(...).orderBy(...). Queries whose
// collection or fields are not string literals are not seen; docs/standards/backend.md
// lists that gap.
import { productSources, read } from "./lib.mjs";

function balanced(src, open) {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "(") depth++;
    else if (src[i] === ")" && --depth === 0) return src.slice(open + 1, i);
  }
  return "";
}

function clauses(text) {
  const fields = [];
  for (const m of text.matchAll(/\bwhere\(\s*["'`]([\w.]+)["'`]\s*,\s*["'`]([^"'`]+)["'`]/g)) fields.push({ field: m[1], op: m[2] });
  for (const m of text.matchAll(/\borderBy\(\s*["'`]([\w.]+)["'`]/g)) fields.push({ field: m[1], op: "order" });
  return fields;
}

function needsComposite(fs) {
  const fields = new Set(fs.map((f) => f.field));
  if (fields.size < 2) return false;
  const nonEq = fs.filter((f) => f.op !== "==");
  return nonEq.length > 0; // equality-only queries are served by index merging
}

export function findQueries() {
  const found = [];
  for (const p of productSources()) {
    const src = read(p);
    for (const m of src.matchAll(/\bquery\(\s*collection(?:Group)?\(\s*[\w$.]+\s*,\s*["'`]([A-Za-z]\w*)["'`]\s*\)/g)) {
      const body = balanced(src, m.index + m[0].indexOf("("));
      found.push({ file: p, collection: m[1], fields: clauses(body) });
    }
    for (const m of src.matchAll(/\.collection(?:Group)?\(\s*["'`]([A-Za-z]\w*)["'`]\s*\)((?:\s*\.(?:where|orderBy|limit|select|offset|startAfter)\((?:[^()]|\([^()]*\))*\))+)/g)) {
      found.push({ file: p, collection: m[1], fields: clauses(m[2]) });
    }
  }
  return found;
}

export default {
  name: "query-indexes",
  rule: "Add a composite index to firestore.indexes.json for every query that combines a range, inequality or orderBy with another field.",
  run() {
    const idx = JSON.parse(read("firestore.indexes.json")).indexes;
    const out = new Set();
    for (const q of findQueries()) {
      if (!needsComposite(q.fields)) continue;
      const want = new Set(q.fields.map((f) => f.field));
      const ok = idx.some((i) => i.collectionGroup === q.collection && [...want].every((w) => i.fields.some((f) => f.fieldPath === w)));
      if (!ok) out.add(`${q.collection}(${[...want].join(",")}) in ${q.file}`);
    }
    return [...out];
  },
};
