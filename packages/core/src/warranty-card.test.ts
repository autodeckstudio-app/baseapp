import { describe, expect, it } from "vitest";
import type { Protection } from "./types/protection.js";
import type { Warranty } from "./types/warranty.js";
import { faceView, olderOnCar, warrantyFaces, warrantyTerm, warrantyViews } from "./warranty-card.js";

const service = (o: object = {}) => ({ id: "s1", name: "Koch Chemie Cb0.01", category: "ceramic", brand: "Koch Chemie", warrantyLabel: null, warrantyDurationValue: null, warrantyDurationUnit: null, ...o }) as never;
const part = { lineId: "booked-0", serviceId: "s1", title: "Koch Chemie Cb0.01", fits: { kind: "ceramic" as const, area: "full_body" as const } } as Parameters<typeof warrantyFaces>[0][number];
const only = (list: ReturnType<typeof warrantyFaces>) => { const [f] = list; if (!f) throw new Error("no card"); return f; };
const faces = (o: { fitted?: object; service?: object; saved?: object } = {}) => warrantyFaces([part], o.fitted as never, () => service(o.service), o.saved as never);

describe("the warranty card fills itself from the job", () => {
  it("product, part of the car and number come from the booking, or from what the team wrote", () => {
    expect(faceView(only(faces()))).toMatchObject({ type: "Ceramic coating", product: "Koch Chemie Cb0.01", detail: "Full car", covered: "", asks: true });
    expect(faceView(only(faces({ fitted: { "booked-0": { name: "Koch Chemie Cb0.01", kind: "ceramic", area: "full_body", roll: "B7" } } }))).detail).toBe("Full car, number B7");
    expect(warrantyFaces([{ ...part, fits: null } as never], undefined, () => service())).toEqual([]);
  });
  it("years: the product's own, then the maker's, then what Office picked once", () => {
    expect(warrantyTerm(service({ warrantyDurationValue: 2, warrantyDurationUnit: "years" }))).toMatchObject({ value: 2, unit: "years" });
    expect(faces({ saved: { s1: { value: 3, unit: "years" } } })[0]).toMatchObject({ asks: false, term: { value: 3, unit: "years", by: "studio" } });
    expect(faces({ saved: { s1: { value: null, unit: null } } })[0]).toMatchObject({ asks: false, term: null });
  });
  it("shows how long, never the extra words behind it", () => {
    expect(faceView(only(faces({ service: { warrantyLabel: "Brand e-warranty: 8 years \u00b7 authorised installer" } }))).covered).toBe("Brand e-warranty: 8 years");
  });
  it("another product never takes the booked one's years", () => {
    const [f] = faces({ saved: { s1: { value: 3, unit: "years" } }, fitted: { "booked-0": { name: "Other coat", kind: "ceramic", area: "full_body" } } });
    expect(f).toMatchObject({ product: "Other coat", term: null, asks: false, brand: null });
  });
  it("after the car is home the real card takes the place of the preview", () => {
    const given = { id: "j1", lineId: "booked-0", serviceId: "s1", serviceName: "Koch Chemie Cb0.01", kind: "ceramic", area: "full_body", warrantyLabel: "3 years", term: { value: 3, unit: "years", by: "studio" }, startDate: "2026-12-26", endDate: "2029-12-26", revokedAt: null, productBatchNumber: null } as Warranty;
    expect(warrantyViews(faces(), [given], null, true)).toMatchObject([{ key: "j1", covered: "3 years", dates: "26 Dec 2026 to 26 Dec 2029", asks: false }]);
    expect(warrantyViews(faces(), [], null, true)).toMatchObject([{ dates: "No card given yet", asks: true }]);
  });
  it("asks only about older film that today's work did not already replace", () => {
    const rec = (id: string, kind: string, o: object = {}) => ({ id, kind, coverage: "full_body", lifecycle: "current", ...o }) as Protection;
    const all = [rec("same", "ceramic"), rec("film", "ppf"), rec("gone", "ppf", { lifecycle: "removed" }), rec("paper", "insurance")];
    expect(olderOnCar(all, faces(), undefined).map((p) => p.id)).toEqual(["film"]);
    expect(olderOnCar(all, [], undefined)).toEqual([]);
  });
});
