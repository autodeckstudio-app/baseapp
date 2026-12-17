import { describe, expect, it } from "vitest";
import type { ReviewRow } from "../lib/office-queues";
import { firstName, reviewOrder, reviewSummary } from "./reviews";

const r = (id: string, rating: number, createdAt: string, replied = false): ReviewRow => ({ id, bookingId: null, jobId: null, rating, comment: "", createdAt, officeReply: replied ? { text: "Thanks", at: createdAt } : null });

describe("reviews", () => {
  it("puts low ratings with no reply first, then newest", () => {
    const rows = [r("a", 5, "2026-12-16"), r("b", 3, "2026-12-14"), r("c", 2, "2026-12-15", true), r("d", 4, "2026-12-17")];
    expect(reviewOrder(rows).map((x) => x.id)).toEqual(["b", "d", "a", "c"]);
  });
  it("sums up the average", () => {
    expect(reviewSummary([])).toBeNull();
    expect(reviewSummary([r("a", 5, "x"), r("b", 4, "x")])).toBe("4.5 average · 2 reviews");
    expect(reviewSummary([r("a", 3, "x")])).toBe("3.0 average · 1 review");
  });
  it("finds a first name", () => {
    expect(firstName("Meera Iyer")).toBe("Meera");
    expect(firstName("")).toBeNull();
  });
});
