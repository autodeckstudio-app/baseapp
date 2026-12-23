import { expect, it } from "vitest";
import { collectAlertText } from "../../lib/money-to-collect.js";

it("the morning alert says how much, how many cars and who has waited longest", () => {
  expect(collectAlertText({ totalPaise: 250000, count: 2, oldestName: "Ravi", oldestDays: 12 })).toEqual({ title: "₹2,500 to collect", body: "2 cars went home without paying. Longest waiting: Ravi, 12 days." });
  expect(collectAlertText({ totalPaise: 80000, count: 1, oldestName: null, oldestDays: null }).body).toBe("1 car went home without paying.");
});
