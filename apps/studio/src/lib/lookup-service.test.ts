import { expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ on: {} as Record<string, (s: unknown) => void>, parts: [] as unknown[] }));
vi.mock("./firebase", () => ({ db: {} }));
vi.mock("firebase/firestore", () => ({
  collection: (_d: unknown, name: string) => name, where: (f: string) => f, orderBy: () => "order", query: (name: string, ...parts: unknown[]) => { h.parts.push(parts); return name; },
  onSnapshot: (name: string, on: (s: unknown) => void) => { h.on[name] = on; return () => { delete h.on[name]; }; },
}));
import { carsByPlate, filterDirectory, listenToDirectory, type CustomerDirectory } from "./lookup-service";

const snap = (rows: Record<string, object>) => ({ docs: Object.entries(rows).map(([id, d]) => ({ id, data: () => d })) });

it("has everyone, stays up to date, and never shows a deleted person or car", () => {
  let dir: CustomerDirectory | null = null;
  const stop = listenToDirectory("t", (d) => { dir = d; }, () => undefined);
  const many = Object.fromEntries(Array.from({ length: 700 }, (_, i) => [`c${i}`, { name: `Person ${i}` }]));
  h.on["customers"]!(snap({ ...many, gone: { name: "Left", deletedAt: "2026-12-01" } }));
  expect(dir).toBeNull(); // nothing is shown until both lists are here
  h.on["vehicles"]!(snap({ v1: { ownerId: "c699", registrationNumber: "GJ01AB1234" }, v2: { ownerId: "c1", registrationNumber: "GJ01AB1299", deletedAt: "2026-12-01" } }));
  expect(dir!.customers).toHaveLength(700);
  expect(filterDirectory(dir!, "gj 01 ab 12").map((c) => c.id)).toEqual(["c699"]);
  expect(carsByPlate(dir!, "ab12").map((v) => v.id)).toEqual(["v1"]);
  expect(carsByPlate(dir!, "a")).toEqual([]);
  h.on["customers"]!(snap({ ...many, fresh: { name: "Added in Office" } }));
  expect(filterDirectory(dir!, "added in").map((c) => c.id)).toEqual(["fresh"]);
  expect(h.parts).toEqual([["tenantId"], ["tenantId"]]); // no cap on either list
  stop(); expect(h.on).toEqual({});
});
