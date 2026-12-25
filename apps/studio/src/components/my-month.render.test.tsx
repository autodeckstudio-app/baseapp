import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ calls: [] as [string, unknown][], data: null as unknown, fail: null as unknown, back: null as null | (() => void) }));
vi.mock("./Sheet", () => ({ Sheet: (p: { open: boolean; children?: unknown }) => (p.open ? p.children : null) }));
vi.mock("../lib/firebase", () => ({ functions: {} }));
vi.mock("expo-router", async () => { const { useEffect } = await import("react"); return { useFocusEffect: (fn: () => void) => useEffect(fn, [fn]) }; });
vi.mock("../lib/on-return", () => ({ onReturn: (work: () => void) => { h.back = work; return () => undefined; } }));
vi.mock("firebase/functions", () => ({ httpsCallable: (_: unknown, name: string) => async (data: unknown) => {
  h.calls.push([name, data]);
  if (name === "getMyMonth") { if (!h.data) throw new Error("offline"); return { data: h.data }; }
  if (h.fail) throw h.fail;
  return { data: {} };
} }));
import { MyMonth } from "./MyMonth";

const mine = (o: object = {}) => ({ month: "2026-12", today: "2026-12-25", leave: [{ id: "l1", from: "2026-12-28", to: "2026-12-29", status: "asked" }], mine: {
  terms: { monthlyPaise: 2_000_000 }, paid: null, advancePaise: 100_000,
  pay: { workingDays: 26, halves: 40, earnedPaise: 1_538_462, overtimeMinutes: 60, overtimePaise: 7_692, days: [{ date: "2026-12-24", record: { checkInAt: "2026-12-24T04:30:00Z", overtime: null } }, { date: "2026-12-23", record: null }] }, ...o } });
const says = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
const row = (r: ReactTestRenderer, title: string) => r.root.findAll((n) => n.props["title"] === title && n.props["onPress"])[0]!;
const send = (r: ReactTestRenderer) => r.root.findAll((n) => n.props["label"] === "Send to office" && n.props["onPress"])[0]!;
let r: ReactTestRenderer;
const show = async () => { await act(async () => { r = create(<MyMonth who="t:me" today="2026-12-25" />); }); };
beforeEach(() => { h.calls = []; h.fail = null; h.data = mine(); });

it("shows salary, days, extra time and what was taken early, and what is to come", async () => {
  await show();
  for (const t of ["Monthly salary", "₹20,000", "20 of 26 days", "Extra time, 1 h", "Taken early", "So far", "₹14,461.54", "Off 28 Dec to 29 Dec"]) expect(says(r)).toContain(t);
});
it("without a salary it says to ask the office, and shows no amount", async () => {
  h.data = mine({ terms: null, advancePaise: 0 }); await show();
  expect(says(r)).toContain("No salary set yet"); expect(says(r)).not.toContain("₹");
});
it("a paid month shows what was paid and when", async () => {
  h.data = mine({ paid: { paidOn: "2026-12-31", halves: 52, workingDays: 26, paidPaise: 2_050_000, overtimePaise: 0, overtimeMinutes: 0, advancePaise: 0, extraPaise: 50_000, extraNote: "Festival" } }); await show();
  for (const t of ["Paid on 31 Dec", "₹20,500", "Festival"]) expect(says(r)).toContain(t);
});
it("extra time goes on a day they were checked in, with a reason", async () => {
  await show();
  await act(async () => { row(r, "Worked extra time?").props["onPress"](); });
  expect(send(r).props["disabled"]).toBe(true);
  await act(async () => { r.root.findAll((n) => n.props["accessibilityLabel"] === "What for" && n.props["onChangeText"])[0]!.props["onChangeText"]("Finishing the Creta film"); });
  await act(async () => { send(r).props["onPress"](); });
  expect(h.calls).toContainEqual(["askOvertime", { date: "2026-12-24", minutes: 60, note: "Finishing the Creta film" }]);
});
it("a day checked in after the page opened can be picked at once", async () => {
  h.data = mine({ pay: { ...(mine().mine.pay), days: [] } }); await show(); h.data = mine();
  await act(async () => { row(r, "Worked extra time?").props["onPress"](); });
  await act(async () => { r.root.findAll((n) => n.props["accessibilityLabel"] === "What for" && n.props["onChangeText"])[0]!.props["onChangeText"]("Late film job"); });
  await act(async () => { send(r).props["onPress"](); });
  expect(h.calls).toContainEqual(["askOvertime", { date: "2026-12-24", minutes: 60, note: "Late film job" }]);
});
it("back in the app, the office's answer shows", async () => {
  h.data = mine({ terms: null }); await show(); expect(says(r)).toContain("No salary set yet");
  h.data = mine(); await act(async () => { h.back?.(); });
  expect(says(r)).toContain("Monthly salary");
});
it("a refusal stays open with the reason", async () => {
  h.fail = Object.assign(new Error("You already asked for these days."), { code: "functions/invalid-argument" }); await show();
  await act(async () => { row(r, "Need time off?").props["onPress"](); });
  await act(async () => { send(r).props["onPress"](); });
  expect(h.calls.at(-1)).toEqual(["askLeave", { from: "2026-12-25", to: "2026-12-25" }]);
  expect(says(r)).toContain("You already asked for these days.");
});
it("when it does not load, one tap tries again", async () => {
  h.data = null; await show(); expect(says(r)).toContain("Your pay did not load");
  h.data = mine(); await act(async () => { row(r, "Your pay did not load").props["onPress"](); });
  expect(says(r)).toContain("Monthly salary");
});
