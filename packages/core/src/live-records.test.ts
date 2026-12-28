import { expect, it } from "vitest";
import { liveRecords, recordOf } from "./live-records";

const doc = (id: string, data: object) => ({ id, data: () => data });

it("shows the same records everywhere: the document's id wins, and deleted ones are gone", () => {
  const rows = liveRecords([doc("a", { name: "Old record without an id" }), doc("b", { id: "wrong", deletedAt: null }), doc("c", { deletedAt: "2026-12-01T00:00:00Z" })]);
  expect(rows).toEqual([{ id: "a", name: "Old record without an id" }, { id: "b", deletedAt: null }]);
  expect(recordOf(doc("c", { deletedAt: "2026-12-01T00:00:00Z" }))).toMatchObject({ id: "c" });
});
