// What the finished website must always hold to. Reads dist/, so it runs after the build.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
const at = (p) => new URL(`../${p}`, import.meta.url).pathname;
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
const files = walk(at("dist")), pages = files.filter((f) => f.endsWith(".html")), text = (f) => readFileSync(f, "utf8");
const name = (f) => f.slice(at("dist").length).replace(/\/index\.html$/, "") || "/";
const source = walk(at("src"));
const cfg = JSON.parse(text(at("vercel.json"))), header = (k) => cfg.headers.find((h) => h.source === "/(.*)").headers.find((h) => h.key === k)?.value;

test("every page has one heading, its own title, a description, its address and the footer links", () => {
  assert.equal(pages.length, 25);
  const titles = new Set();
  for (const f of pages) {
    const h = text(f), title = h.match(/<title>([^<]+)</)[1];
    assert.equal((h.match(/<h1[\s>]/g) ?? []).length, 1, name(f));
    assert(!titles.has(title), title); titles.add(title);
    assert(title.length <= 65, `${title} is too long for a search result`);
    assert(h.match(/<meta name="description" content="([^"]{30,170})"/), name(f));
    if (!f.endsWith("404.html")) assert(h.includes(`<link rel="canonical" href="https://www.autodeck.in${name(f) === "/" ? "/" : name(f)}"`), name(f));
    for (const to of ["/privacy", "/terms", "/faq", "/app"]) assert(h.includes(`href="${to}"`), `${name(f)} ${to}`);
  }
});
test("search engines find every page, and only on the live site", () => {
  const map = text(at("public/sitemap.xml"));
  for (const f of pages) if (!/404\.html$/.test(f)) assert(map.includes(`<loc>https://www.autodeck.in${name(f)}</loc>`), name(f));
  if (process.env.VERCEL_ENV !== "production") for (const f of pages) assert(text(f).includes("noindex, nofollow"));
  assert.match(text(at("src/layouts/Page.astro")), /VERCEL_ENV === "production"/);
});
test("no link and no picture leads nowhere", () => {
  const ids = Object.fromEntries(pages.map((f) => [name(f), new Set([...text(f).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))]));
  for (const f of pages) for (const url of [...text(f).matchAll(/(?:href|src|srcset|poster|data-clip)="(\/[^"]*)"/g)].flatMap((m) => m[1].split(/ \d+w(?:, )?/).filter(Boolean))) {
    const [path, hash] = url.split("#"), page = path === "/" ? "/" : path.replace(/\/$/, "");
    if (/\.[a-z0-9]+$/.test(path)) assert(existsSync(at(`dist${path}`)), `${name(f)}: ${path}`);
    else { assert(ids[page], `${name(f)}: ${url}`); if (hash) assert(ids[page].has(hash), `${name(f)}: ${url}`); }
  }
});
test("prices are never written into the site, only read live", () => {
  for (const f of files.filter((x) => /\.(html|js)$/.test(x))) {
    assert.doesNotMatch(text(f), /basePrice|pricePaise|askingPrice|vehicleCategoryPricing|priceCurrency|lowPrice|highPrice|"offers"\s*:/, f);
    if (f.endsWith(".html") && name(f) !== "/terms") assert.doesNotMatch(text(f), /₹|\b(?:INR|Rs\.?)\s*\d/, name(f));
  }
});
test("no promise the studio did not make", () => {
  for (const f of source.filter((x) => /\.(astro|ts)$/.test(x))) assert.doesNotMatch(text(f), /guaranteed|lifetime|100%|best in|cheapest|\d+[ -]year warranty/i, f);
});
test("the site works under its own security headers", () => {
  const csp = header("Content-Security-Policy");
  for (const need of ["default-src 'self'", "script-src 'self';", "object-src 'none'", "base-uri 'self'", "frame-ancestors 'none'"]) assert(csp.includes(need), need);
  assert.equal(header("X-Content-Type-Options"), "nosniff"); assert.equal(header("X-Frame-Options"), "DENY");
  assert(header("Referrer-Policy")); assert(header("Permissions-Policy"));
  for (const f of pages) {
    const h = text(f);
    for (const [, attrs, body] of h.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) assert(/\bsrc=|ld\+json/.test(attrs) || !body.trim(), `${name(f)} has an inline script`);
    assert.doesNotMatch(h.replace(/<script[\s\S]*?<\/script>/g, ""), /\son[a-z]+="/, name(f));
    for (const [, url] of h.matchAll(/<(?:script|img|source|iframe)\b[^>]*\bsrc="(https?:[^"]+)"/g)) assert.fail(`${name(f)} loads ${url}`);
  }
  for (const f of source) assert.doesNotMatch(text(f), /innerHTML|insertAdjacentHTML|document\.write/, f);
});
test("light enough for a phone on 4G", () => {
  const kb = (p) => statSync(p).size / 1024, scripts = files.filter((f) => f.endsWith(".js")).reduce((n, f) => n + kb(f), 0);
  assert(scripts < 110, `scripts ${scripts} KB`);
  for (const f of files.filter((x) => /\.webp$/.test(x))) assert(kb(f) < 140, `${f} ${kb(f)} KB`);
});
test("every car has its picture in every paint", () => {
  const looks = [...text(at("../../packages/core/src/car-shapes.ts")).match(/CAR_SHAPES = \[(.+)\]/)[1].matchAll(/"(\w+)"/g)].flatMap((s) => [...text(at("../../packages/core/src/car-colours.ts")).match(/CAR_PAINTS = \[(.+)\]/)[1].matchAll(/"(\w+)"/g)].map((p) => `${s[1]}-${p[1]}`));
  assert.equal(looks.length, 90);
  for (const l of looks) assert(existsSync(at(`dist/pictures/side/${l}-side.webp`)), l);
});
test("words stay plain: no emoji and no symbol arrows", () => {
  const banned = /[\p{Emoji_Presentation}\p{Extended_Pictographic}\u{FE0E}\u{FE0F}\u{2190}-\u{21FF}\u{2300}-\u{23FF}\u{2B00}-\u{2BFF}\u{2700}-\u{27BF}]/u;
  for (const f of source) assert.doesNotMatch(text(f), banned, f);
});
test("old addresses still lead somewhere", () => {
  const to = (s) => cfg.redirects.find((r) => r.source === s)?.destination;
  assert.equal(to("/store"), "/shop"); assert.equal(to("/visit"), "/#visit"); assert.equal(to("/services/paint-protection-film"), "/services/paint-protection");
  for (const r of cfg.redirects.filter((x) => x.destination.startsWith("/"))) { const [p, h] = r.destination.split("#"), f = at(`dist${p === "/" ? "" : p}/index.html`); assert(existsSync(f), r.source); if (h) assert(text(f).includes(`id="${h}"`), r.destination); }
});

test("service navigation has readable labels and prices have a no-script fallback", () => {
  const h = text(at("dist/services/index.html"));
  assert.match(h, /<span>Services<\/span>/);
  assert.match(h, /<span>Our work<\/span>/);
  assert.match(h, /<span>Studio<\/span>/);
  const spots = [...h.matchAll(/<b[^>]*data-starts[^>]*>([^<]+)<\/b>/g)];
  assert(spots.length >= 5);
  assert(spots.every((m) => m[1] === "Check in app"));
  assert.match(h, /data-price-retry/);
});
