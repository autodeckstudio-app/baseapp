import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// The emulator answers any query, so only the live database shows a missing index. getCustomerJobs reads a
// customer's visits newest first with the id as tie-breaker, alone, for one car, or for one booking.
type Index = { collectionGroup: string; queryScope: string; fields: { fieldPath: string; order?: string }[] };
const root = join(__dirname, "../../../..");
const { indexes } = JSON.parse(readFileSync(join(root, "firestore.indexes.json"), "utf8")) as { indexes: Index[] };
const source = readFileSync(join(root, "functions/src/functions/customer/getCustomerJobs.ts"), "utf8");

describe("indexes behind a customer's visits", () => {
  it("the query still sorts by createdAt, then id, both newest first", () => {
    expect(source).toContain("orderBy('createdAt','desc').orderBy('id','desc')");
  });
  it.each([[[]], [["vehicleId"]], [["bookingId"]]])("tenant and customer with %j", (extra) => {
    const equal = ["tenantId", "customerId", ...extra].sort();
    const found = indexes.some((i) => i.collectionGroup === "jobs" && i.queryScope === "COLLECTION"
      && i.fields.length === equal.length + 2
      && i.fields.slice(0, -2).map((f) => f.fieldPath).sort().join() === equal.join()
      && i.fields.slice(-2).map((f) => `${f.fieldPath} ${f.order}`).join() === "createdAt DESCENDING,id DESCENDING");
    expect(found).toBe(true);
  });
  it("keeps the older index the Office customer page reads", () => {
    expect(indexes.some((i) => i.collectionGroup === "jobs" && i.fields.map((f) => f.fieldPath).join() === "tenantId,customerId,createdAt")).toBe(true);
  });
});
