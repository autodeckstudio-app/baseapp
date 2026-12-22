import { expect, it, vi } from "vitest";
vi.mock("../lib/firebase", () => ({ functions: {} }));
vi.mock("firebase/functions", () => ({ httpsCallable: () => async () => ({ data: { written: 0, next: null } }) }));
vi.mock("../lib/auth-context", () => ({ useAdminAuth: () => ({ user: null, claims: null }) }));
import { fillAll } from "./CustomerCopiesPanel";

it("follows each page until the server says there is no next page", async () => {
  const pages = [{ written: 300, next: "b300" }, { written: 300, next: "b600" }, { written: 12, next: null }];
  const seen: unknown[] = [];
  const call = vi.fn(async (input: unknown) => { seen.push(input); return { data: pages.shift()! } as never; });
  expect(await fillAll("bookings", call as never)).toBe(612);
  expect(seen).toEqual([{ kind: "bookings" }, { kind: "bookings", startAfter: "b300" }, { kind: "bookings", startAfter: "b600" }]);
});
