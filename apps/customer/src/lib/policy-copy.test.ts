import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { BOOKING_RULES as R, changeLine } from "@autodeck/core";
import { FAQ } from "./studio-info";

const r = (f: string) => readFileSync(new URL(f, import.meta.url).pathname, "utf8");

describe("the booking rules are said from one source", () => {
  it("the website's Terms and answers give the rules in force, and point to each other", () => {
    const terms = r("../../../site/src/data/redesign/terms.html"), site = r("../../../site/src/data/questions.ts");
    expect(terms).toContain(changeLine("washing", R).replaceAll("₹", "&#8377;"));
    expect(terms).toContain(changeLine("ppf", R).replaceAll("₹", "&#8377;"));
    expect(terms).toContain(`${R.waitDays} days`);
    for (const h of [R.dailyFreeHours, R.bigFreeHours]) expect(site).toContain(`free until ${h} hours before`);
    expect(site).toContain('link: { href: "/terms"');
  });
  it("the app's answer gives the hours, and never a percentage or that money is kept", () => {
    const a = FAQ.find((f) => f.q.includes("cancel"))!;
    expect(a.a).toContain(`${R.dailyFreeHours} hours`); expect(a.a).toContain(`${R.bigFreeHours} hours`);
    expect(a.a).not.toMatch(/%|we keep|not refunded/);
  });
});
