// The cars on the website are the same pictures the apps show. They are copied in before a build, never kept twice.
import { cpSync, mkdirSync, readdirSync, rmSync } from "node:fs";
const at = (p) => new URL(p, import.meta.url).pathname;
const out = at("../public/pictures/");
const copy = (from, to, keep) => {
  rmSync(out + to, { recursive: true, force: true });
  mkdirSync(out + to, { recursive: true });
  const files = readdirSync(at(from)).filter(keep);
  for (const f of files) cpSync(at(from) + f, out + to + "/" + f);
  return files.length;
};
const cars = copy("../../customer/public/cars/", "cars", (f) => /-hero(-dark)?\.webp$/.test(f));
const parts = copy("../../customer/public/services/", "parts", (f) => f.endsWith(".webp"));
const side = copy("../../studio/public/cars/", "side", (f) => f.endsWith("-side.webp"));
if (cars < 200 || parts < 401 || side < 100) throw new Error(`car pictures are missing: ${cars} ${parts} ${side}`);
console.log("car pictures copied");
