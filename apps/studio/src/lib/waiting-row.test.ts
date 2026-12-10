import { describe, expect, it } from "vitest";
import { bookingRef, waitingDetail } from "./waiting-row";

const now = new Date("2026-12-08T09:30:00Z"); // 3:00 PM IST

describe("waiting-for-a-bay row detail", () => {
  it("tells two look-alike cars apart by arrival time and booking", () => {
    const a = waitingDetail({ bookingId: "booking_aaa111", standbyArrivedAt: "2026-12-08T05:31:00Z", lines: [{ name: "Brake check" }] }, now);
    const b = waitingDetail({ bookingId: "booking_bbb222", standbyArrivedAt: "2026-12-08T05:35:00Z", lines: [{ name: "Brake check" }] }, now);
    expect(a).toBe("Brake check · Waiting since 11:01 AM · Booking AAA111");
    expect(b).toBe("Brake check · Waiting since 11:05 AM · Booking BBB222");
    expect(a).not.toBe(b);
  });
  it("adds the date when the car has waited since an earlier day", () => {
    expect(waitingDetail({ bookingId: "x1", standbyArrivedAt: "2026-12-07T13:00:00Z" }, now)).toBe("Waiting since 7 Dec, 6:30 PM · Booking X1");
  });
  it("falls back to the job creation time and copes with missing fields", () => {
    expect(waitingDetail({ createdAt: "2026-12-08T04:30:00Z" }, now)).toBe("Waiting since 10:00 AM");
    expect(waitingDetail({}, now)).toBe("");
    expect(bookingRef(null)).toBeNull();
    expect(bookingRef("booking_9f3a7c21")).toBe("3A7C21");
  });
});
