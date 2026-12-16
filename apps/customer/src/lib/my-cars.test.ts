import { describe, expect, it } from "vitest";
import { carNext, carStats, carTabFromParam, comingUp } from "./my-cars";

const NOW = Date.parse("2026-12-16T06:00:00Z");
const S = { w: { id: "w", name: "Foam wash", category: "washing" }, c: { id: "c", name: "Ceramic coating", category: "ceramic" }, g: { id: "g", name: "Full inspection", category: "inspection" } };
const done = (serviceId: string, iso: string, vehicleId = "v1") => ({ id: serviceId + iso, serviceId, status: "DELIVERED", createdAt: iso, sealedAt: iso, vehicleId });

describe("car stats", () => {
  it("counts only delivered visits and names the newest protection", () => {
    const jobs = [done("w", "2026-12-01T10:00:00Z"), done("c", "2026-11-14T10:00:00Z"), { serviceId: "w", status: "CANCELLED", createdAt: "2026-12-02T10:00:00Z", vehicleId: "v1" }];
    expect(carStats(jobs, S, NOW)).toEqual([
      { value: "Ceramic", label: "Protection", tone: "plain" },
      { value: "2", label: "Visits", tone: "plain" },
      { value: "Not yet", label: "Check-up", tone: "muted" },
    ]);
  });
  it("says None and Good honestly", () => {
    const s = carStats([done("g", "2026-11-01T10:00:00Z")], S, NOW);
    expect(s[0]).toEqual({ value: "None", label: "Protection", tone: "muted" });
    expect(s[1]).toEqual({ value: "1", label: "Visit", tone: "plain" });
    expect(s[2]).toEqual({ value: "Good", label: "Health", tone: "good" });
  });
});

describe("car next line", () => {
  it("a car in the studio is followed, not booked", () => {
    expect(carNext([{ id: "j", serviceId: "w", status: "IN_PROGRESS", createdAt: "2026-12-16T05:00:00Z", vehicleId: "v1" }], "v1", S, NOW)).toEqual({ text: "At the studio now", tone: "good", action: "Follow" });
  });
  it("otherwise shows what is due, or that nothing is", () => {
    expect(carNext([done("w", "2026-11-01T10:00:00Z")], "v1", S, NOW).text).toMatch(/^Wash overdue/);
    expect(carNext([], "v1", S, NOW)).toEqual({ text: "Nothing due right now", tone: "good", action: "Book" });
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
