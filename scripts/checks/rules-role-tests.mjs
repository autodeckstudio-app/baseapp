// Every collection with a client rule has a read test for every role, and a write-denied test.
import { read } from "./lib.mjs";
const MATRIX = "functions/src/test/qa/qa-roles-matrix.emulator.test.ts";
export default {
  name: "rules-role-tests",
  rule: `Add every top-level collection in firestore.rules to READ and to the write targets in ${MATRIX}; each entry is tested for every role, deny cases included.`,
  run() {
    const rules = read("firestore.rules");
    const ruled = new Set([...rules.matchAll(/^ {4}match \/([A-Za-z]+)\//gm)].map((m) => m[1]));
    const matrix = read(MATRIX);
    const readBlock = matrix.slice(matrix.indexOf("const READ"), matrix.indexOf("const ROLES"));
    const readTested = new Set([...readBlock.matchAll(/["'`]([A-Za-z]+)\//g)].map((m) => m[1]));
    const writeBlock = (matrix.match(/const targets = \[([^\]]*)\]/) ?? [, ""])[1];
    const writeTested = new Set([...writeBlock.matchAll(/["'`]([A-Za-z]+)\//g)].map((m) => m[1]));
    const out = [];
    for (const c of ruled) {
      if (!readTested.has(c)) out.push(`read matrix missing ${c}`);
      if (!writeTested.has(c)) out.push(`write matrix missing ${c}`);
    }
    return out;
  },
};
