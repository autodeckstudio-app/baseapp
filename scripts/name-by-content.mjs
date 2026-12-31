// Gives every script in an Expo web export a name that changes whenever anything it leads to changes.
// Run after `expo export --platform web`, from the app's folder:  node ../../scripts/name-by-content.mjs
//
// Why: Expo names a script before it writes in the names of the screens it loads later. A release that changes one
// screen can then give the main script new contents under its old name. Phones keep scripts by name (one year on
// Vercel, and in offline-shell.js), so they would go on using the old one, which asks for a screen file that is gone.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const dist = resolve(process.argv[2] ?? "dist"), folder = join(dist, "_expo/static/js/web");
const stop = (why) => { console.error(`FAIL name-by-content: ${why}`); process.exit(1); };
if (!existsSync(folder)) stop(`${folder} is missing: run expo export first`);

const NAME = /-([0-9a-f]{32})\.js$/, MENTION = /\/_expo\/static\/js\/web\/([^"'`\s/]+-[0-9a-f]{32}\.js)/g;
const files = readdirSync(folder), text = new Map(files.map((f) => [f, readFileSync(join(folder, f), "utf8")]));
for (const f of files) if (!NAME.test(f)) stop(`${f} has no hash in its name`);
const mentions = (from, body) => [...body.matchAll(MENTION)].map((m) => text.has(m[1]) ? m[1] : stop(`${from} asks for ${m[1]}, which does not exist`));
const leadsTo = new Map(files.map((f) => [f, mentions(f, text.get(f))]));

const newName = new Map(files.map((f) => {
  const all = new Set([f]);
  for (const x of all) for (const next of leadsTo.get(x)) all.add(next);
  const hash = createHash("md5");
  for (const x of [f, ...[...all].filter((x) => x !== f).sort()]) hash.update(`${x}\0${text.get(x)}\0`);
  return [f, f.replace(NAME, `-${hash.digest("hex")}.js`)];
}));
if (new Set(newName.values()).size !== files.length) stop("two scripts got the same name");

const rename = (body) => body.replace(MENTION, (whole, f) => whole.replace(f, () => newName.get(f)));
const pages = readdirSync(dist).filter((f) => f.endsWith(".html")).map((f) => [join(dist, f), readFileSync(join(dist, f), "utf8")]);
if (!pages.some(([p, body]) => mentions(p, body).length)) stop("no page loads any of the scripts");
for (const [p, body] of pages) writeFileSync(p, rename(body));
for (const f of files) { writeFileSync(join(folder, f), rename(text.get(f))); renameSync(join(folder, f), join(folder, newName.get(f))); }
console.log(`name-by-content ok: ${files.length} scripts`);
