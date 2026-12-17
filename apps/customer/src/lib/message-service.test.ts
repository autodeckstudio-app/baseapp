import { describe, expect, it, vi } from "vitest";
vi.mock("./firebase", () => ({ functions: {} }));
import { messageReady } from "./message-service";

describe("message box", () => {
  it("needs 2 to 500 characters", () => {
    expect(messageReady(" a ")).toBe(false);
    expect(messageReady("Is my car ready?")).toBe(true);
    expect(messageReady("x".repeat(501))).toBe(false);
  });
});
