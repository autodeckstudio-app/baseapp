import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { buildUpcoming, buildHistory, hasArrived, countLabel, whenText } from "./car-timeline";
import type { CarePlan } from "./care-plan";

const day = 86_400_000;
const plan = (o: Partial<CarePlan> = {}): CarePlan => ({ done: [], due: [], nextCoat: null, warranties: [], ...o });
const iso = (days: number) => new Date(Date.now() + days * day).toISOString().slice(0, 10);

describe("car timeline", () => {
  it("coming up is in date order and mixes care plan, papers and warranties", () => {
    const u = buildUpcoming({
      plan: plan({ due: [{ name: "Ceramic", label: "Maintenance coat", dueAt: new Date(Date.now() + 21 * day), days: 21 }], warranties: [{ label: "PPF warranty", endDate: iso(200), days: 200 }] }),
      papers: [{ id: "p1", label: "Insurance", expiresOn: iso(10), days: 10 }, { id: "p2", label: "PUC Certificate", expiresOn: null, days: null }],
    });
    expect(u.map((x) => x.title)).toEqual(["Insurance expires", "Maintenance coat", "PPF warranty ends"]);
    expect(u[0]).toMatchObject({ soon: true, pill: "10 days" });
    expect(u[2]!.soon).toBe(false);
  });
  it("an expired paper is soon and says Expired", () => {
    const u = buildUpcoming({ plan: plan(), papers: [{ id: "p", label: "RC", expiresOn: iso(-3), days: -3 }] });
    expect(u[0]).toMatchObject({ soon: true, pill: "Expired" });
    expect(u[0]!.when).toBe("Overdue");
  });
  it("papers without a date are not invented into the timeline", () => {
    expect(buildUpcoming({ plan: plan(), papers: [{ id: "p", label: "RC", expiresOn: null, days: null }] })).toEqual([]);
  });
  it("history is newest first and keeps the job id and status", () => {
    const h = buildHistory([{ id: "a", title: "Foam wash", also: "", at: "2026-10-01T10:00:00Z", status: "QUALITY_CHECK" }, { id: "b", title: "Detail", also: "Plus wax", at: "2026-10-09T10:00:00Z", status: "CANCELLED" }]);
    expect(h.map((x) => x.jobId)).toEqual(["b", "a"]);
    expect(h[1]!.status).toBe("QUALITY_CHECK");
    expect(h.every((x) => !x.soon)).toBe(true);
  });
  it("a visit whose car has not arrived is not a past visit", () => expect(["PENDING_VEHICLE", "IN_PROGRESS", "DELIVERED", "CANCELLED"].filter((status) => hasArrived({ status }))).toEqual(["IN_PROGRESS", "DELIVERED", "CANCELLED"]));
  it("labels", () => {
    expect(countLabel(1, "visit", "visits")).toBe("1 visit"); expect(countLabel(6, "visit", "visits")).toBe("6 visits");
    expect(whenText(0, 0)).toBe("Today"); expect(whenText(1, 0)).toBe("Tomorrow"); expect(whenText(21, 0)).toBe("In 21 days");
  });
});

describe("car detail lower sections are plain panels", () => {
  const src = readFileSync(`${__dirname}/../app/(tabs)/garage/[id].tsx`, "utf8");
  it("has one Coming up panel, with counts on visits, and no Care plan or Done block stack", () => {
    expect(src).toContain('<Section name="Coming up">');
    expect(src).toContain("countLabel(");
    expect(src).not.toContain("Next maintenance coat");
    expect(src).not.toContain('<Kicker>Care plan</Kicker>');
    expect(src).not.toContain("Warranty certificate");
  });
  it("keeps invoice links and the add-document flow; the PDF download control is removed (history records stay)", () => {
    expect(src).toContain("history-invoice-");
    expect(src).not.toContain("Download service history");
    expect(src).not.toContain("historyReportHtml");
    expect(src).toContain("Save paper");
  });
});

describe("car room shows only the latest 3 visits", () => {
  it("latestVisits keeps the newest 3 and leaves shorter lists alone", async () => {
    const { latestVisits, HISTORY_PREVIEW } = await import("./car-timeline");
    expect(HISTORY_PREVIEW).toBe(3);
    expect(latestVisits([1, 2, 3, 4, 5])).toEqual([1, 2, 3]);
    expect(latestVisits([1, 2])).toEqual([1, 2]);
  });
  it("the car page History tab lists every past visit (approved 3-tab redesign: no preview cap, no See all)", () => {
    // Contract updated for the approved mockup (00-tabs-final; Gauri "looks nice" 2 Nov 14:44;
    // Meet "Accept gauris changes" 16:25): the History tab shows the full list on the page itself.
    const page = readFileSync(`${__dirname}/../app/(tabs)/garage/[id].tsx`, "utf8");
    expect(page).toContain("past.map(");
    expect(page).not.toContain("latestVisits(past).map");
    expect(page).not.toContain("history-see-all");
    expect(page).toContain('pathname: "/(tabs)/garage/history", params: { vehicleId: id }');
  });
});
