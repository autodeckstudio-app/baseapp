import { describe, expect, it, vi } from "vitest";
vi.mock("./firebase", () => ({ functions: {} }));
import { chatErrorText, chatTime } from "./job-messages";

describe("job messages", () => {
  it("keeps the server's plain reason and hides the rest", () => {
    expect(chatErrorText(new Error("failed-precondition: This customer is not on the app yet. Call them instead."))).toBe("This customer is not on the app yet. Call them instead.");
    expect(chatErrorText(new Error("internal"))).toMatch(/did not go through/);
  });
  it("shows time only for today", () => {
    const now = Date.parse("2026-12-16T12:00:00+05:30");
    expect(chatTime("2026-12-16T16:42:00+05:30", now)).toBe("4:42 pm");
    expect(chatTime("2026-12-15T16:42:00+05:30", now)).toBe("15 Dec, 4:42 pm");
  });
});
