import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { cancellationLine, cancellationPolicySummary } from "@autodeck/core";

const r = (f: string) => readFileSync(new URL(f, import.meta.url).pathname, "utf8");

describe("cancel bands come from one source", () => {
  it("the summary states both bands", () => {
    const t = cancellationPolicySummary();
    for (const x of ["4 hours", "₹100", "24 hours", "20%"]) expect(t).toContain(x);
    expect(cancellationLine("washing")).toContain("4 hours");
    expect(cancellationLine("ceramic")).toContain("24 hours");
  });
  it("app FAQs retain the core summary; the website's answer gives the same hours as its Terms", () => {
    expect(r("./studio-info.ts")).toContain("cancellationPolicySummary(true)");
    const terms = r("../../../site/src/data/redesign/terms.html"), site = r("../../../site/src/data/questions.ts");
    expect(terms).not.toContain("please contact AutoDeck before confirming your booking");
    for (const hours of ["4 hours before", "24 hours before"]) { expect(terms).toContain(`free until ${hours}`); expect(site).toContain(`free to cancel until ${hours}`); }
    expect(site).toContain('link: { href: "/terms"');
  });
});

it("app FAQs do not promise the same reschedule allowance for every service",()=>{for(const f of ["./studio-info.ts"]){const text=r(f);expect(text).not.toMatch(/reschedule (from Bookings )?up to two times/);expect(text).toContain("Open your booking to see the change options available for that service.");}});
