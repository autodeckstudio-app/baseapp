import { describe, it, expect } from "vitest";
import { jobStage } from "./job-stage";
describe("jobStage slot started", () => {
  it("keeps the normal line before the slot", () => expect(jobStage("PENDING_VEHICLE")!.line).toBe("Bring it in at your booked time."));
  it("states the fact once the slot has started, with no instruction", () => {
    const l = jobStage("PENDING_VEHICLE", true)!.line; expect(l).not.toMatch(/Bring it in/); expect(l).toBe("Your car has not arrived yet."); expect(l).not.toMatch(/started|ended|slot/i);
  });
  it("does not touch started jobs", () => expect(jobStage("IN_PROGRESS", true)!.line).toBe("Your car is being worked on now."));
});

import { readyRowTitle } from "../lib/booking-rules";
import { visitTiming, customerTimingLine } from "@autodeck/core";
describe("timing pane + status card + row title agree for every visit phase", () => {
  const base = { id: "j", status: "PENDING_VEHICLE", scheduledAt: "2026-10-29T08:30:00.000Z", estimatedEndAt: "2026-10-29T09:15:00.000Z", scheduledDate: "2026-10-29", estimatedEndDate: "2026-10-29" } as never;
  const at = (iso: string) => Date.parse(iso);
  it.each([
    ["before start", "2026-10-29T07:00:00.000Z", "upcoming", false, "Expected ready"],
    ["inside slot", "2026-10-29T08:40:00.000Z", "due", true, "Expected ready"],
    ["after slot", "2026-10-29T10:00:00.000Z", "not_arrived", true, "Planned end"],
  ])("%s", (_n, now, phase, started, title) => {
    const t = visitTiming(base, at(now));
    expect(t.phase).toBe(phase);
    const slotStarted = t.phase === "due" || t.phase === "not_arrived";
    expect(slotStarted).toBe(started);
    expect(readyRowTitle(t.phase)).toBe(title);
    const card = jobStage("PENDING_VEHICLE", slotStarted)!.line;
    const pane = customerTimingLine(t);
    if (slotStarted) { expect(card).toBe("Your car has not arrived yet."); expect(pane).not.toBe(""); expect(card).not.toBe(pane); }
    else expect(card).toBe("Bring it in at your booked time.");
  });
  it("overrun keeps Planned end", () => expect(readyRowTitle("overrun")).toBe("Planned end"));
});

import { showsPlannedEnd } from "../lib/booking-rules";
describe("a checked-in car waiting on a quote (QA-10)", () => {
  // Quote-on-request walk-in: 0 minute catalogue duration, so the planned end equals check-in.
  const job = { id: "j", status: "VEHICLE_RECEIVED", scheduledAt: "2026-10-29T08:30:00.000Z", estimatedEndAt: "2026-10-29T08:30:00.000Z" } as never;
  const now = Date.parse("2026-10-29T08:33:00.000Z");
  it("quoted: asks for the customer's approval, with no delay line and no planned end row", () => {
    const t = visitTiming({ ...(job as object), quoteStatus: "quoted" } as never, now);
    expect(customerTimingLine(t)).toBe("Waiting for your quote approval");
    expect(customerTimingLine(t)).not.toMatch(/Taking longer than planned/);
    expect(showsPlannedEnd(t.phase)).toBe(false);
  });
  it("requested: says the studio is preparing the quote", () => {
    const t = visitTiming({ ...(job as object), quoteStatus: "requested" } as never, now);
    expect(customerTimingLine(t)).toBe("Waiting for the studio's quote");
    expect(showsPlannedEnd(t.phase)).toBe(false);
  });
  it("approved: normal timing comes back", () => {
    const t = visitTiming({ ...(job as object), quoteStatus: "approved" } as never, now);
    expect(t.phase).toBe("overrun");
    expect(showsPlannedEnd(t.phase)).toBe(true);
  });
});
