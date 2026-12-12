// File and folder names follow docs/standards/naming.md.
import { trackedFiles, read, isCode } from "./lib.mjs";

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const CAMEL = /^[a-z][a-zA-Z0-9]*$/;
const PASCAL = /^[A-Z][a-zA-Z0-9]*$/;
const ROUTE_SEGMENT = /^([a-z0-9]+(-[a-z0-9]+)*|\[{1,2}(\.\.\.)?[a-zA-Z]+\]{1,2}|\([a-z0-9-]+\)|_layout|\+html|\+not-found|_sitemap)$/;
const ROUTE_ROOTS = [/^apps\/(customer|studio)\/src\/app\//, /^apps\/admin\/src\/app\//, /^apps\/site\/src\/pages\//];
const SCOPES = /^(apps\/[^/]+\/src|packages\/[^/]+\/src|functions\/src|scripts)\//;

function exportsName(path, name) {
  const src = read(path);
  const re = new RegExp(`export\\s+(default\\s+)?(async\\s+)?(function\\*?|const|let|class|type|interface|enum)\\s+${name}\\b|export\\s*\\{[^}]*\\b${name}\\b[^}]*\\}`);
  return re.test(src) || (PASCAL.test(name) && /export\s+default\b/.test(src));
}

export default {
  name: "naming",
  rule: "Files: route files follow the router; a camelCase or PascalCase file exports that exact name; every other file and folder is kebab-case. No two names in a folder may differ only by case or a trailing number.",
  run() {
    const out = [];
    const files = trackedFiles().filter((p) => SCOPES.test(p) && !p.includes("/fixtures/") && !p.includes("/assets/") && !p.includes("/public/"));
    const dirs = new Set();
    const byDir = new Map();
    for (const p of files) {
      const parts = p.split("/");
      const base = parts.at(-1);
      const stem = base.split(".")[0];
      const dir = parts.slice(0, -1).join("/");
      if (!byDir.has(dir)) byDir.set(dir, []);
      byDir.get(dir).push(stem);
      for (let i = 2; i < parts.length - 1; i++) dirs.add(parts.slice(0, i + 1).join("/"));
      const inRoutes = ROUTE_ROOTS.some((r) => r.test(p));
      if (inRoutes && ROUTE_SEGMENT.test(stem)) continue;
      if (!isCode(p) && !/\.(css|astro|md|json)$/.test(p)) continue;
      if (KEBAB.test(stem) || stem === "index") continue;
      if (p.endsWith(".astro") && PASCAL.test(stem)) continue; // an Astro component is its default export
      // A test is named after the file it tests.
      if (/\.(test|spec)\./.test(base) && files.some((f) => f !== p && f.startsWith(`${dir}/${stem}.`) && !/\.(test|spec)\./.test(f))) continue;
      if ((CAMEL.test(stem) || PASCAL.test(stem)) && isCode(p) && exportsName(p, stem)) continue;
      out.push(`file ${p}`);
    }
    for (const d of dirs) {
      const name = d.split("/").at(-1);
      const inRoutes = ROUTE_ROOTS.some((r) => r.test(d + "/"));
      if (KEBAB.test(name) || (inRoutes && ROUTE_SEGMENT.test(name)) || name === "__tests__") continue;
      out.push(`folder ${d}`);
    }
    for (const [dir, stems] of byDir) {
      const uniq = [...new Set(stems)];
      const lower = new Map();
      for (const s of uniq) {
        const k = s.toLowerCase();
        if (lower.has(k) && lower.get(k) !== s) out.push(`case-only twins ${dir}/${s} and ${lower.get(k)}`);
        lower.set(k, s);
      }
      const set = new Set(uniq);
      for (const s of uniq) {
        const m = s.match(/^(.*?[a-zA-Z-])(\d{1,3})$/);
        if (m && set.has(m[1].replace(/-$/, ""))) out.push(`number-only twins ${dir}/${s} and ${m[1].replace(/-$/, "")}`);
      }
    }
    return out;
  },
};
