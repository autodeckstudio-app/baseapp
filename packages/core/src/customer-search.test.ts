import { expect, it } from "vitest";
import { mobileNumber } from "./customer-search.js";

it("saves a mobile one way, however it was typed", () => {
  for (const typed of ["9800000001", "98000 00001", "+91 98000-00001", "09800000001", "919800000001"]) expect(mobileNumber(typed)).toBe("+919800000001");
  expect(mobileNumber("+971 50 123 4567")).toBe("+971501234567");
  for (const wrong of ["", "12345", "5800000001", "98000000011", "+91 12345", "+0 98000 00001", "name"]) expect(mobileNumber(wrong)).toBeNull();
});
