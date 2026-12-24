import { describe, expect, it } from "vitest";
import { carTabFromParam, comingUp, paperRows } from "./my-cars";

const NOW = Date.parse("2026-12-16T06:00:00Z");

describe("paper rows", () => {
  it("puts the paper that ends first on top, says plainly when it ends, and leaves replaced and rejected ones out", () => {
    const rows = paperRows([
      { id: "a", kind: "INSURANCE", expiresOn: "2027-06-14", status: "VERIFIED" },
      { id: "b", kind: "PUC", expiresOn: "2026-12-28", status: "PENDING" },
      { id: "c", kind: "RC", expiresOn: null, status: "VERIFIED" },
      { id: "d", kind: "PUC", expiresOn: "2026-10-01", status: "VERIFIED" },
      { id: "e", kind: "OTHER", title: "Loan letter", expiresOn: null, status: "VERIFIED", supersededAt: "2026-12-01" },
      { id: "f", kind: "RC", expiresOn: null, status: "REJECTED" },
    ], NOW);
    expect(rows.map((r) => [r.title, r.sub, r.late])).toEqual([["PUC", "Expired", true], ["PUC", "Ends in 12 days", false], ["Insurance", "Ends 14 June 2027", false], ["RC book", "Kept safe here", false]]);
  });
});

describe("coming up", () => {
  const cars = [{ id: "v1", name: "Creta" }, { id: "v2", name: "Thar" }];
  it("lists the next three dates soonest first and skips old, rejected and replaced papers", () => {
    const rows = comingUp({
      cars, now: NOW, club: { name: "Gold", endDate: "2026-12-22" },
      papers: [
        { id: "a", vehicleId: "v2", kind: "PUC", expiresOn: "2027-01-03", status: "VERIFIED" },
        { id: "b", vehicleId: "v1", kind: "INSURANCE", expiresOn: "2027-02-12", status: "PENDING" },
        { id: "c", vehicleId: "v1", kind: "PUC", expiresOn: "2026-10-01", status: "VERIFIED" },
        { id: "d", vehicleId: "v1", kind: "FASTAG", expiresOn: "2027-01-10", status: "REJECTED" },
        { id: "e", vehicleId: "v1", kind: "RC", expiresOn: "2027-01-05", status: "VERIFIED", supersededAt: "2026-12-01" },
        { id: "f", vehicleId: "v1", kind: "OTHER", expiresOn: "2027-01-05", status: "VERIFIED" },
      ],
    });
    expect(rows.map((r) => [r.title, r.detail, r.day, r.month])).toEqual([
      ["Club renews", "Gold", "22", "Dec"],
      ["PUC ends", "Thar", "3", "Jan"],
      ["Insurance renews", "Creta", "12", "Feb"],
    ]);
  });
  it("is empty when nothing is close", () => {
    expect(comingUp({ cars, papers: [], club: { name: "Gold", endDate: "2027-12-01" }, now: NOW })).toEqual([]);
  });
});

describe("carTabFromParam", () => {
  it("maps old and new tab names, defaulting to Overview", () => {
    expect(carTabFromParam("documents")).toBe("papers");
    expect(carTabFromParam("upcoming")).toBe("overview");
    expect(carTabFromParam("protection")).toBe("protection");
    expect(carTabFromParam(["history"])).toBe("history");
    expect(carTabFromParam("nope")).toBe("overview");
    expect(carTabFromParam(undefined)).toBe("overview");
  });
});
