import { describe, expect, it } from "vitest";
import { canVisit, homeFor, isStudioPath } from "./staff-access";

describe("staff access", () => {
  it("denies Studio role on every Admin-host route", () => {
    expect(canVisit("studio", "/jobs")).toBe(false);
    expect(canVisit("studio", "/jobs/abc")).toBe(false);
    expect(canVisit("studio", "/bookings")).toBe(false);
    expect(canVisit("studio", "/payments")).toBe(false);
    expect(canVisit("studio", "/staff")).toBe(false);
    expect(canVisit("studio", "/jobsx")).toBe(false);
  });
  it("lets admins everywhere", () => {
    expect(canVisit("admin", "/payments")).toBe(true);
  });
  it("never lets customers in", () => {
    expect(canVisit("customer", "/jobs")).toBe(false);
  });
  it("sends each role home", () => {
    expect(homeFor("studio")).toBe("/login");
    expect(homeFor("admin")).toBe("/dashboard");
    expect(isStudioPath("/bookings/1")).toBe(true);
  });
});

describe("retired roles", () => {
  it("old superadmin and accountant tokens see nothing", () => {
    expect(canVisit("superadmin" as never, "/staff")).toBe(false);
    expect(canVisit("accountant" as never, "/accountant")).toBe(false);
    expect(homeFor("accountant" as never)).toBe("/login");
  });
});
