import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { cancellationPolicySummary, cancellationLine } from "@autodeck/core";

const r = (f: string) => readFileSync(new URL(f, import.meta.url).pathname, "utf8");

describe("cancel bands come from one source", () => {
  it("the summary states both bands", () => {
    const t = cancellationPolicySummary();
    for (const x of ["4 hours", "₹100", "24 hours", "20%"]) expect(t).toContain(x);
    expect(cancellationLine("washing")).toContain("4 hours");
    expect(cancellationLine("ceramic")).toContain("24 hours");
  });
  it("app FAQs retain the core summary; the site FAQ stays contact-first while Terms publishes the bands", () => {
    expect(r("./studio-info.ts")).toContain("cancellationPolicySummary(true)");expect(r("./showcase.ts")).toContain("cancellationPolicySummary()");
    const approved = "For cancellation, refund, pickup, warranty or membership terms, please contact AutoDeck before confirming your booking.";
    expect(r("../../../site/src/data/redesign/terms.html")).not.toContain(approved);
    for (const page of ["faq"]) {
      expect(r(`../../../site/src/pages/${page}.astro`)).toContain(`../data/redesign/${page}.html?raw`);
      const content = r(`../../../site/src/data/redesign/${page}.html`);
      expect(content).toContain(approved);
      expect(content).not.toContain(cancellationPolicySummary());
      expect(content).not.toMatch(/conditions shown for your booking before confirming|Your booking shows the final terms/i);
    }
  });
});

it("app FAQs do not promise the same reschedule allowance for every service",()=>{for(const f of ["./studio-info.ts","./showcase.ts"]){const text=r(f);expect(text).not.toMatch(/reschedule (from Bookings )?up to two times/);expect(text).toContain("Open your booking to see the change options available for that service.");}});
