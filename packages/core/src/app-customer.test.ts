import { expect, it } from "vitest";
import { customerKind, onTheApp } from "./app-customer.js";

it("signing in makes an app customer, a login made at the counter does not", () => {
  expect(customerKind({ authUid: "" })).toBe("Walk-in");
  expect(customerKind({ authUid: "u1", appSince: null })).toBe("Walk-in");
  expect(customerKind({ authUid: "u1", appSince: "2026-12-01T00:00:00Z" })).toBe("App customer");
  expect(onTheApp({ authUid: "u1" })).toBe(true);
});
