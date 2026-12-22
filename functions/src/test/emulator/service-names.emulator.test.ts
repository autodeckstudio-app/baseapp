/** getServiceNames (launch plan Phase 2): names only, own tenant only, retired services included. */
import { describe, it, expect, beforeAll } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { getServiceNames } from "../../functions/service/getServiceNames";

const db = getFirestore();
const tenantId = "service-names-tenant";
const auth = (role: string, t = tenantId) => ({ uid: `${role}-names`, token: { role, tenantId: t, studioId: null }, rawToken: "test" });
const call = (a: unknown, data: unknown) => getServiceNames.run({ auth: a, data } as never) as Promise<{ names: Record<string, string> }>;

beforeAll(async () => {
  await db.doc("services/sn-live").set({ id: "sn-live", tenantId, name: "Foam wash", active: true, basePrice: 50000, internalRating: "B" });
  await db.doc("services/sn-retired").set({ id: "sn-retired", tenantId, name: "Old polish", active: false, basePrice: 90000 });
  await db.doc("services/sn-other").set({ id: "sn-other", tenantId: "someone-else", name: "Other tenant wash", active: true });
});

describe("getServiceNames", () => {
  it("names a customer's live and retired services, and nothing else about them", async () => {
    const r = await call(auth("customer"), { ids: ["sn-live", "sn-retired", "sn-missing"] });
    expect(r).toEqual({ names: { "sn-live": "Foam wash", "sn-retired": "Old polish" } });
  });
  it("never names another tenant's service", async () => {
    expect((await call(auth("customer"), { ids: ["sn-other"] })).names).toEqual({});
  });
  it("needs sign-in and refuses odd input", async () => {
    await expect(call(undefined, { ids: ["sn-live"] })).rejects.toMatchObject({ code: "unauthenticated" });
    await expect(call(auth("customer"), { ids: [] })).rejects.toThrow();
    await expect(call(auth("customer"), { ids: ["sn-live"], extra: 1 })).rejects.toThrow();
  });
});
