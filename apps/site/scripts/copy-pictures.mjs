// The cars on the website are the same pictures the apps show. They are copied in before a build, never kept twice.
import { cpSync, mkdirSync, readdirSync, rmSync } from "node:fs";
const at = (p) => new URL(p, import.meta.url).pathname, from = at("../../studio/public/cars/"), to = at("../public/pictures/side/");
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
const files = readdirSync(from).filter((f) => f.endsWith("-side.webp"));
if (files.length < 90) throw new Error(`car pictures are missing: ${files.length}`);
for (const f of files) cpSync(from + f, to + f);
console.log("car pictures copied");
