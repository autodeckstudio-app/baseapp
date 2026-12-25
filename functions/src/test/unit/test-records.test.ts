import { expect, it } from "vitest";
import { COLLECTIONS } from "@autodeck/database";
import { KEPT, REMOVED, SHARED } from "../../lib/test-records.js";

it("every kind of record has a decision: it goes with its customer, it stops the removal, or it stays", () => {
  const decided = [...Object.keys(REMOVED), ...SHARED, ...KEPT];
  expect(new Set(decided).size).toBe(decided.length);
  expect([...decided].sort()).toEqual(Object.keys(COLLECTIONS).sort());
});

it("the studio, its team, prices and the activity log are never in the list that goes", () => {
  for (const k of ["tenants", "employees", "attendance", "salaries", "expenses", "services", "studioConfig", "auditLog", "dailyClosings", "inventoryItems"]) expect(REMOVED).not.toHaveProperty(k);
});
