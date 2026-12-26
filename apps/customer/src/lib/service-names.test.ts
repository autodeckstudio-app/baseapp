import { expect, it, vi } from "vitest";
vi.mock("./firebase", () => ({ functions: {} }));
vi.mock("firebase/functions", () => ({ httpsCallable: () => async () => ({ data: { names: {} } }) }));
import { loadServiceNames, missingNameIds } from "./service-names";

it("a failed call leaves ids unremembered so the next visit asks again", async () => {
  const fail = vi.fn(async () => { throw new Error("offline"); });
  expect(await loadServiceNames(["x1"], fail as never)).toEqual({});
  expect(missingNameIds(["x1"], {})).toEqual(["x1"]);
});
