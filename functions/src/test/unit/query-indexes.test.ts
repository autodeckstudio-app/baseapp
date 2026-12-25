// Every sorted or ranged query in the apps and the server must have its index in firestore.indexes.json. The emulator
// answers without one and the live database refuses, so this is the only place it can be caught before release.
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const ROOT = resolve(__dirname, "../../../..");
type Index = { collectionGroup: string; fields: { fieldPath: string; order?: string; arrayConfig?: string }[] };
const indexes = (JSON.parse(readFileSync(resolve(ROOT, "firestore.indexes.json"), "utf8")) as { indexes: Index[] }).indexes;

export interface Found { at: string; collection: string; equal: string[]; sort: [string, "ASCENDING" | "DESCENDING"][] }
const RANGE = ["<", "<=", ">", ">=", "!=", "not-in"];
const text = (n: ts.Node | undefined) => (n && ts.isStringLiteralLike(n) ? n.text : null);

function collectionOf(n: ts.Node): string | null {
  const lit = text(n);
  if (lit) return lit;
  return /COLLECTIONS\.(\w+)\(\)$/.exec(n.getText())?.[1] ?? null;
}

/** Queries whose collection and fields are written out. One built from variables is skipped, never guessed. */
function queriesIn(file: string, src: string): Found[] {
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: Found[] = [];
  const add = (node: ts.Node, collection: string | null, steps: { name: string; args: readonly ts.Expression[] }[]) => {
    const equal: string[] = [], range: string[] = [], sort: Found["sort"] = [];
    for (const s of steps) {
      const field = text(s.args[0]);
      if (!field) return;
      if (s.name === "where") (RANGE.includes(text(s.args[1]) ?? "") ? range : equal).push(field);
      else sort.push([field, text(s.args[1]) === "desc" ? "DESCENDING" : "ASCENDING"]);
    }
    if (!sort.length) for (const r of new Set(range)) sort.push([r, "ASCENDING"]);
    if (collection && sort.length) out.push({ at: `${file}:${sf.getLineAndCharacterOfPosition(node.getStart()).line + 1}`, collection, equal: [...new Set(equal)], sort });
  };
  const visit = (n: ts.Node): void => {
    if (ts.isCallExpression(n)) {
      const name = ts.isPropertyAccessExpression(n.expression) ? n.expression.name.text : ts.isIdentifier(n.expression) ? n.expression.text : "";
      const parentStep = n.parent && ts.isPropertyAccessExpression(n.parent) && ["where", "orderBy"].includes(n.parent.name.text);
      if ((name === "where" || name === "orderBy") && ts.isPropertyAccessExpression(n.expression) && !parentStep) {
        const steps: { name: string; args: readonly ts.Expression[] }[] = [];
        let c: ts.Expression = n, collection: string | null = null;
        while (ts.isCallExpression(c)) {
          if (ts.isIdentifier(c.expression)) {
            // `col(X)` is the shared shorthand for one business's rows of X.
            if (c.expression.text === "col" && c.arguments[0]) { collection = collectionOf(c.arguments[0]); steps.push({ name: "where", args: [ts.factory.createStringLiteral("tenantId"), ts.factory.createStringLiteral("==")] }); }
            break;
          }
          if (!ts.isPropertyAccessExpression(c.expression)) break;
          const m = c.expression.name.text;
          if (m === "where" || m === "orderBy") steps.unshift({ name: m, args: c.arguments });
          else if (m === "collection" && c.arguments[0]) { collection = collectionOf(c.arguments[0]); break; }
          c = c.expression.expression;
        }
        add(n, collection, steps);
      } else if (name === "query" && n.arguments[0] && ts.isCallExpression(n.arguments[0]) && n.arguments[0].arguments[1]) {
        const steps = n.arguments.slice(1).filter(ts.isCallExpression).map((a) => ({ name: a.expression.getText(), args: a.arguments })).filter((s) => ["where", "orderBy"].includes(s.name));
        const dynamic = n.arguments.slice(1).some((a) => !ts.isCallExpression(a));
        if (!dynamic) add(n, collectionOf(n.arguments[0].arguments[1]), steps);
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** The database joins indexes that end in the same sort, so together they only have to cover every equal field. */
function served(q: Found, have: readonly Index[] = indexes): boolean {
  const equal = q.equal.filter((f) => !q.sort.some(([s]) => s === f));
  if (!equal.length && q.sort.length === 1) return true;
  const covered = new Set<string>();
  let any = false;
  for (const i of have.filter((x) => x.collectionGroup === q.collection)) {
    const head = i.fields.slice(0, i.fields.length - q.sort.length), tail = i.fields.slice(i.fields.length - q.sort.length);
    if (i.fields.length < q.sort.length || !q.sort.every(([f, o], k) => tail[k]?.fieldPath === f && tail[k]?.order === o) || !head.every((f) => equal.includes(f.fieldPath))) continue;
    any = true;
    for (const f of head) covered.add(f.fieldPath);
  }
  return any && equal.every((f) => covered.has(f));
}

describe("every sorted query has its index", () => {
  it("in the server and the three apps", () => {
    const files = execSync("git ls-files 'functions/src/**/*.ts' 'apps/*/src/**/*.ts' 'apps/*/src/**/*.tsx' 'packages/*/src/**/*.ts'", { cwd: ROOT }).toString().trim().split("\n").filter((f) => !/\.test\.|\/test\/|\/scripts\//.test(f));
    const found = files.flatMap((f) => { const src = readFileSync(resolve(ROOT, f), "utf8"); return /orderBy|"[<>]=?"/.test(src) ? queriesIn(f, src) : []; });
    expect(found.length).toBeGreaterThan(30);
    expect(found.filter((q) => !served(q)).map((q) => `${q.at} ${q.collection}: ${q.equal.join(", ")} then ${q.sort.map(([f, o]) => `${f} ${o}`).join(", ")}`)).toEqual([]);
  });
  it("tells a wrong direction from a right one", () => {
    const have: Index[] = [{ collectionGroup: "bookings", fields: [{ fieldPath: "studioId", order: "ASCENDING" }, { fieldPath: "at", order: "ASCENDING" }] }];
    const q = (o: string) => queriesIn("x.ts", `db.collection("bookings").where("studioId", "==", s)${o}`)[0]!;
    expect(served(q('.orderBy("at", "desc")'), have)).toBe(false);
    expect(served(q('.orderBy("at")'), have)).toBe(true);
    expect(served(q('.where("at", ">=", d)'), have)).toBe(true);
  });
});
