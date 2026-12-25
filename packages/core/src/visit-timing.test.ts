function fixtureValue<T>(value:T|null|undefined):T { if(value===null||value===undefined)throw Error('Missing required test fixture value'); return value; }
import { describe, it, expect } from "vitest";
import { visitTiming, formatSpan, customerTimingLine, hasPlannedEnd, hasTimingLabel } from "./visit-timing.js";
import type { JobStatus } from "./types/job.js";

const T = (s: string) => Date.parse(`2026-10-29T${s}:00+05:30`);
const slot = { scheduledAt: "2026-10-29T15:00:00+05:30", estimatedEndAt: "2026-10-29T15:45:00+05:30" };

describe("visitTiming", () => {
  it("counts down before the slot and only emphasises when soon is set", () => {
    expect(visitTiming({ status: "PENDING_VEHICLE", ...slot }, T("12:50"))).toMatchObject({ phase: "upcoming", label: "In 2h 10m", soon: false, needsAttention: false });
    expect(visitTiming({ status: "PENDING_VEHICLE", ...slot }, T("13:30"), { soonMinutes: 120 })).toMatchObject({ soon: true, tone: "warning", label: "In 1h 30m" });
  });
  it("is due from the slot start with elapsed time and no invented grace", () => {
    expect(visitTiming({ status: "PENDING_VEHICLE", ...slot }, T("15:00")).label).toBe("Due now");
    expect(visitTiming({ status: "PENDING_VEHICLE", ...slot }, T("15:20"))).toMatchObject({ phase: "due", label: "Due now, 20 min since start", needsAttention: true });
  });
  it("turns Late only when a grace is configured", () => {
    expect(visitTiming({ status: "PENDING_VEHICLE", ...slot }, T("15:20"), { lateAfterMinutes: 15 })).toMatchObject({ label: "Late, 20 min past start", tone: "error" });
    expect(visitTiming({ status: "PENDING_VEHICLE", ...slot }, T("15:10"), { lateAfterMinutes: 15 }).label).toBe("Due now, 10 min since start");
  });
  it("keeps an unarrived booking visible after its planned end", () => {
    expect(visitTiming({ status: "PENDING_VEHICLE", ...slot }, T("18:00"))).toMatchObject({ phase: "not_arrived", needsAttention: true, label: "Not arrived, slot ended 2h 15m ago" });
  });
  it("running then overrun, never hidden", () => {
    expect(visitTiming({ status: "IN_PROGRESS", ...slot }, T("15:30"))).toMatchObject({ phase: "running", label: "Planned end in 15 min" });
    expect(visitTiming({ status: "IN_PROGRESS", ...slot }, T("16:25"))).toMatchObject({ phase: "overrun", label: "Over planned end by 40 min", needsAttention: true });
  });
  it("a repair with no planned length is never late and has no planned end", () => {
    const repair = { scheduledAt: slot.scheduledAt, estimatedEndAt: slot.scheduledAt };
    for (const status of ["VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK"] as const) {
      const t = visitTiming({ status, ...repair, quoteStatus: "approved" }, T("18:00"));
      expect(t).toMatchObject({ phase: "unknown", label: "", needsAttention: false });
      expect(customerTimingLine(t)).toBe("");
    }
    expect(hasPlannedEnd(repair)).toBe(false);
    expect(hasPlannedEnd(slot)).toBe(true);
  });
  it("the 26 Oct job started 13h29m before its slot is running, then overrun days later", () => {
    const old = { scheduledAt: "2026-10-26T14:00:00+05:30", estimatedEndAt: "2026-10-26T14:45:00+05:30" };
    expect(visitTiming({ status: "IN_PROGRESS", ...old }, T("04:50")).label).toBe("Over planned end by 2d 14h");
  });
  it("ready, and closed states carry no timing", () => {
    expect(visitTiming({ status: "READY_FOR_DELIVERY", ...slot }, T("16:00")).phase).toBe("ready");
    for (const s of (["DELIVERED", "CANCELLED"] as const)) expect(visitTiming({ status: s, ...slot }, T("16:00"))).toMatchObject({ phase: "closed", label: "", needsAttention: false });
  });
  it("formats spans", () => {
    expect([0, 59, 60, 125, 1440, 1500].map(formatSpan)).toEqual(["0 min", "59 min", "1h", "2h 5m", "1d", "1d 1h"]);
  });
  it("standby is its own state: never not-arrived, never needs attention, any time of day", () => {
    for (const at of ["12:00", "15:10", "23:00"]) expect(visitTiming({ status: "STANDBY", ...slot }, T(at))).toMatchObject({ phase: "standby", needsAttention: false, label: "Arrived, waiting for a bay" });
    expect(customerTimingLine(visitTiming({ status: "STANDBY", ...slot }, T("23:00")))).toBe("Your car has arrived and is waiting for a bay");
  });
  it("every real JobStatus gives a defined phase; open jobs with unreadable times are unknown, not closed", () => {
    const all: JobStatus[] = ["PENDING_VEHICLE", "STANDBY", "VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY", "DELIVERED", "CANCELLED"];
    const bad = { scheduledAt: "garbage", estimatedEndAt: "" };
    const phases = all.map((s) => visitTiming({ status: s, ...bad }, T("12:00")).phase);
    expect(phases).toEqual(["unknown", "standby", "unknown", "unknown", "unknown", "ready", "closed", "closed"]);
  });
  it("customer lines come from phase and minutes", () => {
    const old = { scheduledAt: "2026-10-26T14:00:00+05:30", estimatedEndAt: "2026-10-26T14:45:00+05:30" };
    expect(customerTimingLine(visitTiming({ status: "IN_PROGRESS", ...old }, T("04:50")))).toBe("Taking longer than planned");
    expect(customerTimingLine(visitTiming({ status: "PENDING_VEHICLE", ...slot }, T("18:00")))).toBe("Your slot has ended and your car has not been checked in");
    expect(customerTimingLine(visitTiming({ status: "PENDING_VEHICLE", ...slot }, T("15:20")))).toBe("Your slot has started");
    expect(customerTimingLine(visitTiming({ status: "DELIVERED", ...slot }, T("15:20")))).toBe("");
  });
  it("a malformed stored status at run time gives unknown timing, not closed and not a raw string", () => {
    for (const bad of ["ON_HOLD", "", undefined, 7]) {
      const t = visitTiming({ status: bad as unknown as JobStatus, ...slot }, T("16:00"));
      expect(t).toMatchObject({ phase: "unknown", label: "", needsAttention: false });
      expect(customerTimingLine(t)).toBe("");
    }
  });
  it("no screen draws a blank pill: unknown and closed have no label", () => {
    expect(hasTimingLabel(visitTiming({ status: "ON_HOLD" as unknown as JobStatus, ...slot }, T("16:00")))).toBe(false);
    expect(hasTimingLabel(visitTiming({ status: "DELIVERED", ...slot }, T("16:00")))).toBe(false);
    expect(hasTimingLabel(visitTiming({ status: "IN_PROGRESS", ...slot }, T("15:30")))).toBe(true);
  });
});

import{recordedReadyAt}from'./visit-timing';
it('old ready records retain collection attention with actual ready age, never the planned end age',()=>{const now=Date.parse('2026-11-15T00:23:00+05:30'),history=[{status:'VEHICLE_RECEIVED',changedAt:'2026-10-21T14:54:00+05:30'},{status:'IN_PROGRESS',changedAt:'2026-11-04T02:58:00+05:30'},{status:'QUALITY_CHECK',changedAt:'2026-11-04T02:58:00+05:30'},{status:'READY_FOR_DELIVERY',changedAt:'2026-11-04T02:58:00+05:30'}];const t=visitTiming({status:'READY_FOR_DELIVERY',scheduledAt:fixtureValue(history[0]).changedAt,estimatedEndAt:'2026-10-21T16:54:00+05:30',statusHistory:history},now);expect(t).toMatchObject({phase:'ready',needsAttention:true,tone:'warning',label:'Collection pending · ready recorded 10d 21h ago'});expect(recordedReadyAt(history,now)).toBe(fixtureValue(history[3]).changedAt);expect(t.label).not.toContain('24d');expect(visitTiming({status:'READY_FOR_DELIVERY',...slot},now).label).toContain('date needs review')});
it('missing, future, malformed and superseded ready dates never create collection history',()=>{const now=T('16:00');for(const h of[[],[{status:'READY_FOR_DELIVERY',changedAt:'bad'}],[{status:'READY_FOR_DELIVERY',changedAt:'2026-12-01'}],[{status:'READY_FOR_DELIVERY',changedAt:'2026-10-29T14:00:00+05:30'},{status:'IN_PROGRESS',changedAt:'2026-10-29T15:00:00+05:30'}]])expect(recordedReadyAt(h,now)).toBeNull()});

describe("visitTiming with a quote (QA-10)", () => {
  // A quote-on-request walk-in: the catalogue gives 0 minutes, so the planned end equals check-in.
  const zero = { scheduledAt: "2026-10-29T15:00:00+05:30", estimatedEndAt: "2026-10-29T15:00:00+05:30" };
  it("an unapproved quote never reports an overrun or a planned end", () => {
    for (const quoteStatus of ["requested", "quoted"] as const) {
      for (const status of ["VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "STANDBY"] as JobStatus[]) {
        const t = visitTiming({ status, ...zero, quoteStatus }, T("15:03"));
        expect(t).toMatchObject({ phase: "quote_pending", label: "Quote pending", needsAttention: false, quote: quoteStatus });
        expect(t.label).not.toContain("planned end");
      }
    }
  });
  it("the customer sees who the quote is waiting on, never a delay", () => {
    const quoted = visitTiming({ status: "VEHICLE_RECEIVED", ...zero, quoteStatus: "quoted" }, T("15:03"));
    expect(customerTimingLine(quoted)).toBe("Waiting for your quote approval");
    const requested = visitTiming({ status: "VEHICLE_RECEIVED", ...zero, quoteStatus: "requested" }, T("15:03"));
    expect(customerTimingLine(requested)).toBe("Waiting for the studio's quote");
    expect(customerTimingLine(quoted)).not.toContain("Taking longer");
  });
  it("an approved quote times normally, including an overrun", () => {
    expect(visitTiming({ status: "VEHICLE_RECEIVED", ...slot, quoteStatus: "approved" }, T("15:10"))).toMatchObject({ phase: "running", label: "Planned end in 35 min" });
    expect(visitTiming({ status: "IN_PROGRESS", ...slot, quoteStatus: "approved" }, T("16:25"))).toMatchObject({ phase: "overrun", needsAttention: true });
    expect(visitTiming({ status: "IN_PROGRESS", ...slot }, T("16:25")).phase).toBe("overrun");
  });
  it("a car not yet arrived keeps its arrival timing, and closed jobs stay closed", () => {
    expect(visitTiming({ status: "PENDING_VEHICLE", ...slot, quoteStatus: "requested" }, T("12:50")).phase).toBe("upcoming");
    expect(visitTiming({ status: "DELIVERED", ...slot, quoteStatus: "quoted" }, T("16:25")).phase).toBe("closed");
  });
});
