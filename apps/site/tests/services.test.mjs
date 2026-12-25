import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const at = (p) => new URL(`../${p}`, import.meta.url), text = (p) => readFileSync(at(p), "utf8");
const SLUGS = ["paint-protection", "ceramic-coating", "paint-protection-coating", "sprayed-film", "detailing", "washing", "garage", "modifications"];
const schemas = (h) => [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const plain = (s) => s.replace(/<[^>]+>/g, " ").replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/\s+/g, " ");

test("each service page says what it is without any script running", () => {
  for (const s of SLUGS) {
    const h = text(`dist/services/${s}/index.html`), body = plain(h);
    for (const part of ["Your choices", "Good for", "Not for", "After care", "Questions", "See it for your car"]) assert(body.includes(part), `${s}: ${part}`);
    const all = schemas(h), type = (t) => all.find((x) => x["@type"] === t);
    assert.equal(type("Service").url, `https://www.autodeck.in/services/${s}`);
    assert.equal(type("BreadcrumbList").itemListElement.length, 2);
    for (const q of type("FAQPage").mainEntity) { assert(body.includes(q.name), q.name); assert(body.includes(plain(q.acceptedAnswer.text).trim()), q.name); }
  }
});
test("the questions page tells search engines exactly what it shows", () => {
  const h = text("dist/faq/index.html"), faq = schemas(h).find((x) => x["@type"] === "FAQPage"), body = plain(h);
  assert(faq.mainEntity.length >= 8);
  for (const q of faq.mainEntity) assert(body.includes(q.name) && body.includes(q.acceptedAnswer.text), q.name);
});
test("every kind of work has exactly one home, and Home only points at kinds that exist", () => {
  const pages = text("src/data/service-pages.ts"), kinds = [...pages.matchAll(/kinds: \[([^\]]+)\]/g)].flatMap((m) => [...m[1].matchAll(/"([\w-]+)"/g)].map((x) => x[1]));
  const words = text("../../packages/core/src/service-map.ts").match(/export type ServiceKind =([\s\S]*?);/)[1], every = [...words.matchAll(/"([\w-]+)"/g)].map((m) => m[1]);
  assert.deepEqual([...kinds].sort(), [...every].sort());
  for (const [, k] of text("src/data/car-parts.ts").matchAll(/kind: "([\w-]+)"/g)) assert(kinds.includes(k), k);
});
test("the visit uses the stage names the app uses", () => {
  const steps = [...text("src/data/visit-steps.ts").matchAll(/name: "([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(steps, ["Car is here", "Working on it", "Final check", "Ready", "Handed over"]);
});
test("answers about cancelling follow the rules the app enforces", () => {
  const core = text("../../packages/core/src/cancellation-policy.ts"), q = text("src/data/questions.ts");
  assert(q.includes(`free to cancel until ${core.match(/CANCEL_SHORT = \{ freeUntilHours: (\d+)/)[1]} hours before`));
  assert(q.includes(`free to cancel until ${core.match(/CANCEL_BIGGER = \{ freeUntilHours: (\d+)/)[1]} hours before`));
  assert(q.includes(`${text("../../packages/core/src/advance-split.ts").match(/ADVANCE_PERCENT = (\d+)/)[1]}% advance`));
});
