import { expect, it } from "vitest";
import { PROBLEM_KINDS, problemRoom, problemText } from "./problem-report";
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
