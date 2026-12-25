import { describe, expect, it } from "vitest";
import { todayCar, type ServiceJob } from "@autodeck/core";
import { carPeople, myOrder } from "./my-cars";

const NOW = Date.parse("2026-12-25T06:00:00Z");
const car = (id: string, lead: string | null, over: Partial<ServiceJob> = {}) => todayCar({
  id, status: "IN_PROGRESS", assignedEmployeeId: lead, leadName: lead ? `Name ${lead}` : null, scheduledAt: "2026-12-25T05:00:00Z", estimatedEndAt: "2026-12-25T08:00:00Z", createdAt: "2026-12-25T05:00:00Z", statusHistory: [], ...over,
} as unknown as ServiceJob, undefined, NOW);
const ids = (list: { job: { id: string } }[]) => list.map((c) => c.job.id);

describe("today, my cars first", () => {
  it("puts my cars before free ones and a teammate's last, even when theirs is late", () => {
    const o = myOrder([car("theirs", "b", { estimatedEndAt: "2026-12-25T05:30:00Z" }), car("free", null), car("mine", "a"), car("mine2", "a")], "a");
    expect(o.now?.job.id).toBe("mine");
    expect(ids(o.mine)).toEqual(["mine2"]);
    expect(ids(o.rest)).toEqual(["free", "theirs"]);
  });
  it("shows a free car first when I have none, and changes nothing before anyone has a car", () => {
    expect(myOrder([car("theirs", "b"), car("free", null)], "a").now?.job.id).toBe("free");
    const o = myOrder([car("x", null), car("y", null, { status: "READY_FOR_DELIVERY" })], null);
    expect([o.now?.job.id, ids(o.mine), ids(o.rest)]).toEqual(["y", [], ["x"]]);
  });
  it("a car still to come never pushes one that is here off the top", () => {
    const o = myOrder([car("later", null, { status: "PENDING_VEHICLE", scheduledAt: "2026-12-25T09:00:00Z", estimatedEndAt: "2026-12-25T10:00:00Z" }), car("theirs", "b")], "a");
    expect(o.now?.job.id).toBe("theirs");
    expect(ids(o.rest)).toEqual([]);
  });
  it("one visit can have two people, and people drop off when their part is done", () => {
    const parts = [{ id: "1", status: "IN_PROGRESS", assignedEmployeeId: "a", leadName: "A" }, { id: "2", status: "IN_PROGRESS", assignedEmployeeId: "b", leadName: "B" }, { id: "3", status: "DELIVERED", assignedEmployeeId: "c", leadName: "C" }] as ServiceJob[];
    expect(carPeople({ ...parts[0]!, parts }).map((p) => p.name)).toEqual(["A", "B"]);
  });
});
