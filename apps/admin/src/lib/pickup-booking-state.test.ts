import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { pickupRowState, pickupCounts } from "./pickup-booking-state";

const r = { kind: "drop", status: "REQUESTED" };
describe("admin pickup row state", () => {
  it("flags cancelled and missing bookings and blocks approve", () => {
    expect(pickupRowState(r, "b1", { b1: "CANCELLED" }, 300).actionable).toBe(false);
    expect(pickupRowState(r, "gone", { b1: "ACTIVE" }, 300)).toMatchObject({ actionable: false });
  });
  it("keeps a completed booking with a drop owed actionable", () => {
    expect(pickupRowState(r, "b1", { b1: "COMPLETED" }, 300)).toMatchObject({ actionable: true });
  });
  it("does not call a booking missing when the feed is not loaded or is at its cap", () => {
    expect(pickupRowState(r, "b1", null, 300).actionable).toBe(true);
    const full = Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`x${i}`, "ACTIVE"]));
    expect(pickupRowState(r, "unseen", full, 300).actionable).toBe(true);
  });
  it("the page keeps the request visible and blocks yes and done, not no", () => {
    const p = readFileSync(join(__dirname, "../app/(admin)/pickups/page.tsx"), "utf8");
    expect(p).toContain("pickupRowState(");
    const panel = readFileSync(join(__dirname, "../experience/pickup-panel.tsx"), "utf8");
    expect(panel.match(/disabled=\{busy \|\| !state\.actionable\}/g)).toHaveLength(2);
    // Saying no stays open for a booking that was cancelled.
    expect(panel).toContain('{live ? <Row onPress={() => answer(plain("DECLINED")');
  });
});

describe("admin pickup counts", () => {
  const rows = [
    { kind: "drop", status: "REQUESTED", bookingId: "live" },
    { kind: "drop", status: "REQUESTED", bookingId: "dead" },
    { kind: "drop", status: "CONFIRMED", bookingId: "dead" },
    { kind: "drop", status: "CONFIRMED", bookingId: "live" },
    { kind: "drop", status: "DONE", bookingId: "dead" },
  ];
  it("splits actionable from needs-closure per own status and keeps every row counted in All", () => {
    const c = pickupCounts(rows, { live: "ACTIVE", dead: "CANCELLED" }, 300);
    expect(c).toMatchObject({ REQUESTED: 1, closeRequested: 1, CONFIRMED: 1, closeConfirmed: 1, DONE: 1, ALL: 5 });
  });
  it("treats everything as actionable while the booking feed is not loaded", () => {
    expect(pickupCounts(rows, null, 300)).toMatchObject({ REQUESTED: 2, CONFIRMED: 2, closeRequested: 0, closeConfirmed: 0 });
  });
});

it('tab totals count both waiting rows once, without confusing plus arithmetic or changing eligibility',async()=>{const{pickupTabCount}=await import('./pickup-booking-state');const c=pickupCounts([{kind:'pickup',status:'REQUESTED',bookingId:'ok'},{kind:'pickup',status:'REQUESTED',bookingId:'gone'}],{ok:'ACTIVE'},300);expect(pickupTabCount(c,'REQUESTED')).toBe(2);expect(c.REQUESTED).toBe(1);expect(c.closeRequested).toBe(1);expect(pickupTabCount(c,'ALL')).toBe(2);const page=readFileSync(join(__dirname,'../app/(admin)/pickups/page.tsx'),'utf8');expect(page).not.toContain('to close`');expect(page).not.toContain('Rs 100 per leg');expect(page).toContain('Check booking');const panel=readFileSync(join(__dirname,'../experience/pickup-panel.tsx'),'utf8');expect(panel).toContain('PICKUP_FREE_ROAD_METERS / 1000');});
