import { beforeEach, describe, expect, it, vi } from "vitest";

const disk = vi.hoisted(() => new Map<string, string>());
vi.mock("@react-native-async-storage/async-storage", () => ({ default: { getItem: async (k: string) => disk.get(k) ?? null, setItem: async (k: string, v: string) => { disk.set(k, v); }, removeItem: async (k: string) => { disk.delete(k); } } }));
import { forgetSavedCopy, readSavedCopy, saveBookingsCopy, savePapersCopy } from "./saved-copy";

const booking = { id: "bk1", vehicleId: "v", scheduledDate: "2027-01-02", scheduledTime: "10:00", status: "CONFIRMED", totalAmount: 250000, notes: "PRIVATE" } as never;
const paper = { id: "p1", kind: "INSURANCE", reference: "PRIVATE-NUMBER", expiresOn: "2027-05-01", evidenceUrl: "https://private" } as never;

describe("saved copy", () => {
  beforeEach(() => disk.clear());
  it("keeps bookings and papers together, without amounts, notes, numbers or photos", async () => {
    await Promise.all([saveBookingsCopy("a", [booking], () => "Foam wash", () => "Tata Nexon", 5), savePapersCopy("a", "v", "Tata Nexon", [paper], 6)]);
    const c = await readSavedCopy();
    expect(c?.bookings).toHaveLength(1);
    expect(c?.papers["v"]?.rows).toEqual([{ id: "p1", name: "Insurance", expiresOn: "2027-05-01" }]);
    expect([...disk.values()].join()).not.toMatch(/PRIVATE|250000|https/);
  });
  it("never mixes two customers", async () => {
    await saveBookingsCopy("a", [booking], () => "Foam wash", () => "Tata Nexon");
    await savePapersCopy("b", "v2", "Kia Seltos", [paper]);
    const c = await readSavedCopy();
    expect(c?.owner).toBe("b");
    expect(c?.bookings).toEqual([]);
  });
  it("is gone after sign-out, even when a save was still running", async () => {
    void saveBookingsCopy("a", [booking], () => "Foam wash", () => "Tata Nexon");
    await forgetSavedCopy();
    expect(await readSavedCopy()).toBeNull();
  });
  it("ignores a damaged copy", async () => {
    disk.set("autodeck.saved-copy", "{oops");
    expect(await readSavedCopy()).toBeNull();
  });
});
