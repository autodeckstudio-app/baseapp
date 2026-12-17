import { describe, expect, it, vi } from "vitest";
vi.mock("./firebase", () => ({ db: {}, functions: {} }));
vi.mock("@autodeck/ui/web", () => ({ createWebPush: () => ({}) }));
import { alertRoute, countNew, type StaffAlert } from "./alerts-service";

const a = (p: Partial<StaffAlert>): StaffAlert => ({ id: "1", title: "New booking", body: "", entityType: "Booking", entityId: "b1", createdAt: "2026-12-15T10:00:00Z", ...p });

describe("staff alerts", () => {
  it("counts only alerts after the last visit", () => {
    expect(countNew([a({}), a({ createdAt: "2026-12-15T08:00:00Z" })], "2026-12-15T09:00:00Z")).toBe(1);
    expect(countNew([a({})], "")).toBe(0);
  });
  it("opens the right floor page", () => {
    expect(alertRoute(a({ entityType: "Job", entityId: "j1" }))).toBe("/(tabs)/jobs/j1");
    expect(alertRoute(a({ entityType: "Quote" }))).toBe("/(tabs)/service-quotes");
    expect(alertRoute(a({ title: "Pickup to do" }))).toBe("/(tabs)/pickups");
    expect(alertRoute(a({ entityType: "StoreOrder", entityId: "o1", title: "New store order" }))).toBe("/(tabs)/store-orders");
    expect(alertRoute(a({}))).toBe("/(tabs)/expected");
    expect(alertRoute(a({ entityType: null }))).toBeNull();
  });
});
