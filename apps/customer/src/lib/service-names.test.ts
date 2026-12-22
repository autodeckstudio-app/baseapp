import { expect, it, vi } from "vitest";
vi.mock("./firebase", () => ({ functions: {} }));
vi.mock("firebase/functions", () => ({ httpsCallable: () => async () => ({ data: { names: {} } }) }));
import { cachedName, loadServiceNames, missingNameIds } from "./service-names";

it("asks the server once per id, in batches of 50, and remembers misses", async () => {
  const ids = Array.from({ length: 60 }, (_, i) => `s${i}`);
  const call = vi.fn(async ({ ids: batch }: { ids: string[] }) => ({ data: { names: Object.fromEntries(batch.filter((id) => id !== "s3").map((id) => [id, `Name ${id}`])) } }));
  const out = await loadServiceNames([...ids, "s0"], call as never);
  expect(call).toHaveBeenCalledTimes(2);
  expect(call.mock.calls[0]![0].ids).toHaveLength(50);
  expect(out["s59"]).toBe("Name s59");
  expect(out["s3"]).toBeUndefined();
  expect(cachedName("s1")).toBe("Name s1");
  expect(missingNameIds(["s3", "s1", "new"], {})).toEqual(["new"]);
  await loadServiceNames(["s1", "s3"], call as never);
  expect(call).toHaveBeenCalledTimes(2);
});

it("a failed call leaves ids unremembered so the next visit asks again", async () => {
  const fail = vi.fn(async () => { throw new Error("offline"); });
  expect(await loadServiceNames(["x1"], fail as never)).toEqual({});
  expect(missingNameIds(["x1"], {})).toEqual(["x1"]);
});
