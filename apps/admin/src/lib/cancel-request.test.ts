// Firebase sends an undefined field as null and the server refuses null, so a cancellation carries only what it needs
// (every cancellation from the Office failed on 25 Dec 2026).
import { expect, it, vi } from "vitest";
const sent = vi.hoisted(() => ({ calls: [] as unknown[] }));
vi.mock("firebase/functions", () => ({ httpsCallable: () => async (data: unknown) => { sent.calls.push(data); return { data: {} }; } }));
vi.mock("./firebase", () => ({ functions: {} }));
import { adminCancelBooking } from "./bookings-service";

it("sends the booking, the reason and the fee choice, and nothing empty", async () => {
  const input = { bookingId: "b1", reason: "Test", feeAction: "waive" as const, preview: true };
  await adminCancelBooking(input);
  expect(sent.calls).toEqual([input]);
  expect(Object.values(sent.calls[0] as object)).not.toContain(undefined);
});
