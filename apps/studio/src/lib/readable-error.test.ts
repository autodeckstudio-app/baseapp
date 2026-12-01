import { it, expect } from "vitest";
import { readableErrorMessage, TECHNICAL_ERROR_FALLBACK } from "../../../../packages/ui/src/components/readable-error";

it("replaces database rule errors, bare error codes and long internals with a plain sentence", () => {
  expect(readableErrorMessage("evaluation error at L236:22 for 'get' @ L236, false for 'get' @ L584, Null value error.")).toBe(TECHNICAL_ERROR_FALLBACK);
  expect(readableErrorMessage("internal")).toBe(TECHNICAL_ERROR_FALLBACK);
  expect(readableErrorMessage("Missing or insufficient permissions. (permission-denied)")).toBe(TECHNICAL_ERROR_FALLBACK);
  expect(readableErrorMessage("x".repeat(200))).toBe(TECHNICAL_ERROR_FALLBACK);
});

it("keeps plain sentences written for staff", () => {
  expect(readableErrorMessage("Could not refresh services. Try again before continuing.")).toBe("Could not refresh services. Try again before continuing.");
  expect(readableErrorMessage("Unavailable")).toBe("Unavailable");
  expect(readableErrorMessage(undefined)).toBeUndefined();
});
