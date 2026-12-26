import { expect, it } from "vitest";
import { PROBLEM_KINDS, problemRoom, problemText, tellUsBy } from "./problem-report";
import { messageReady } from "./message-service";
import { vi } from "vitest";
vi.mock("./firebase", () => ({ functions: {} }));

it("says what the problem is about and always fits one message", () => {
  const about = "Ceramic coating, 20 Dec 2026, AD-7K2M-9XQP";
  expect(problemText(about, "Bill looks wrong", " Charged twice ")).toBe(`Problem: Bill looks wrong. About: ${about}. Charged twice`);
  for (const kind of PROBLEM_KINDS) {
    const long = "a".repeat(300);
    expect(messageReady(problemText(long, kind, "x".repeat(problemRoom(long, kind) - 1)))).toBe(true);
  }
});

it("tellUsBy names the seventh day after the car went home, and nothing after it", () => {
  const home = "2026-12-20T10:00:00Z";
  expect(tellUsBy(home, Date.parse("2026-12-21T10:00:00Z"))).toBe("27 Dec");
  expect(tellUsBy(home, Date.parse("2026-12-28T10:00:00Z"))).toBeNull();
  expect(tellUsBy(null, 0)).toBeNull();
});
