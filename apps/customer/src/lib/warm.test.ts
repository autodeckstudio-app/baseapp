import { afterEach, expect, it, vi } from "vitest";
import { warmPages } from "./warm";
afterEach(() => vi.unstubAllGlobals());
it("fetches the next pages one after another, never on a phone that saves data", async () => {
  const got: number[] = [], page = (n: number) => async () => { got.push(n); };
  vi.stubGlobal("requestIdleCallback", (f: () => void) => { f(); return 1; });
  vi.stubGlobal("navigator", { connection: { saveData: true } });
  await warmPages([page(1)]); expect(got).toEqual([]);
  vi.stubGlobal("navigator", {});
  // Without a network it stops, and the next start goes again.
  await warmPages([page(1), async () => { throw new Error("offline"); }, page(3)]); expect(got).toEqual([1]);
  await warmPages([page(1), page(2)]); expect(got).toEqual([1, 1, 2]);
  await warmPages([page(1)]); expect(got).toEqual([1, 1, 2]);
});
