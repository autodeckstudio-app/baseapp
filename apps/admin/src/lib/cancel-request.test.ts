// A normal cancellation has no payment check. Firebase sends an undefined field as null and the server refuses null,
// so the field must be left out completely (every cancellation from the Office failed on 25 Dec 2026).
import { expect, it, vi } from "vitest";
const sent = vi.hoisted(() => ({ calls: [] as unknown[] }));
vi.mock("firebase/functions", () => ({ httpsCallable: () => async (data: unknown) => { sent.calls.push(data); return { data: {} }; } }));
vi.mock("./firebase", () => ({ functions: {} }));
import { adminCancelBooking } from "./bookings-service";

it("leaves the payment check out when there is none, and sends it when there is", async () => {
  const base = { bookingId: "b1", reason: "Test", feeAction: "waive" as const, preview: true };
  await adminCancelBooking({ ...base, paymentCheck: undefined });
  expect(Object.keys(sent.calls[0] as object)).not.toContain("paymentCheck");
  const paymentCheck = { confirmed: true as const, note: "Seen in Razorpay" };
  await adminCancelBooking({ ...base, paymentCheck });
  expect(sent.calls[1]).toEqual({ ...base, paymentCheck });
});
