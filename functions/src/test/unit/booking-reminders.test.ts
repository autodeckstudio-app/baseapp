import { describe, it, expect } from "vitest";
import { bookingReminderText, pickTimeReminderText } from "@autodeck/core";
import { reminderMark, sendBookingReminders, waitingMark } from "../../lib/booking-reminders.js";

const H = 3_600_000, M = 60_000;
const now = Date.parse("2026-10-17T06:00:00Z");
const bk = (o: Record<string, unknown>) => ({ id: "b1", tenantId: "t", customerId: "c1", status: "CONFIRMED", scheduledAt: new Date(now + 24 * H - 5 * M).toISOString(), ...o });
function fakeDb(rows: Record<string, unknown>[]) {
  const notes = new Map<string, unknown>();
  // Answers like the real one: only the rows inside the asked range.
  type Ask = [string, string, string];
  const query = (asks: Ask[]): object => ({
    where: (...a: Ask) => query([...asks, a]), limit: () => query(asks),
    get: async () => ({ docs: rows.filter((r) => asks.every(([f, op, v]) => { const x = r[f]; return typeof x === "string" && (op === ">" ? x > v : x <= v); })).map((r) => ({ data: () => r })) }),
  });
  const db = { collection: () => ({
    where: (...a: Ask) => query([a]),
    doc: (id: string) => ({ get: async () => ({ data: () => undefined }), create: async (n: unknown) => { if (notes.has(id)) throw Object.assign(new Error("x"), { code: 6 }); notes.set(id, n); } }),
  }) };
  return { db: db as never, notes };
}

describe("booking reminders", () => {
  it("fires only in the 15 minutes under 24h and 2h", () => {
    expect(reminderMark(24 * H - 5 * M)).toBe(24);
    expect(reminderMark(2 * H - 1 * M)).toBe(2);
    expect(reminderMark(12 * H)).toBeNull();
    expect(reminderMark(24 * H + M)).toBeNull();
    expect(reminderMark(2 * H - 20 * M)).toBeNull();
    expect([reminderMark(48 * H - M), reminderMark(48 * H - M, true)]).toEqual([null, 48]);
  });
  it("bigger work is also reminded two days before, a wash is not", async () => {
    const at = new Date(now + 48 * H - M).toISOString();
    const { db, notes } = fakeDb([bk({ scheduledAt: at, cancelCategories: ["washing"] }), bk({ id: "big", scheduledAt: at, cancelCategories: ["ppf"] })]);
    expect((await sendBookingReminders(db, now)).sent).toBe(1);
    expect([...notes.keys()][0]).toMatch(/^bkrem-big-/);
  });
  it("a booking waiting for a time is reminded three times, at eleven, and never while its product is on the way", async () => {
    const DAY = 24 * H, eleven = Date.parse("2026-10-17T05:35:00Z");
    expect([1, 7, 8, 30, 53, 59, 60, 67].map((d) => waitingMark(now - d * DAY, 60, now))).toEqual([null, 7, null, 30, 53, null, null, null]);
    const waits = { scheduledAt: new Date(now - 40 * DAY).toISOString(), waitingSince: new Date(eleven - 7 * DAY - H).toISOString() };
    const { db, notes } = fakeDb([bk(waits), bk({ ...waits, id: "here", order: { step: "here" } }), bk({ ...waits, id: "way", order: { step: "ordered" } })]);
    expect((await sendBookingReminders(db, now)).sent).toBe(0);
    expect((await sendBookingReminders(db, eleven)).sent).toBe(2);
    expect((await sendBookingReminders(db, eleven + 5 * M)).sent).toBe(0);
    expect([...notes.values()].map((n) => (n as { title: string }).title)).toEqual(["Pick your new time", "Your product is here"]);
  });
  it("sends once per booking, slot and mark, and a reschedule gets fresh ones", async () => {
    const { db, notes } = fakeDb([bk({})]);
    expect((await sendBookingReminders(db, now)).sent).toBe(1);
    expect((await sendBookingReminders(db, now)).sent).toBe(0);
    const t = Date.parse(bk({}).scheduledAt as string);
    expect([...notes.keys()]).toEqual([`bkrem-b1-${t}-24`]);
    const moved = fakeDb([bk({ scheduledAt: new Date(now + 2 * H - M).toISOString() })]);
    expect((await sendBookingReminders(moved.db, now)).sent).toBe(1);
  });
  it("skips unconfirmed, cancelled and customer-less bookings", async () => {
    const { db } = fakeDb([bk({ status: "PENDING" }), bk({ id: "x", status: "CANCELLED" }), bk({ id: "y", customerId: "" })]);
    expect((await sendBookingReminders(db, now)).sent).toBe(0);
  });
  it("wording is plain: no offer, price or promise", () => {
    for (const text of [...([48, 24, 2] as const).map((h) => bookingReminderText(h, "Sun, 18 Oct, 10:00 am")), ...(["product", "paid", "unpaid"] as const).map((k) => pickTimeReminderText(k, "16 Dec"))]) expect(JSON.stringify(text)).not.toMatch(/\boff\b|%|discount|\bfree\b|\bRs\b|\u20b9|\u2014/i);
  });
});
