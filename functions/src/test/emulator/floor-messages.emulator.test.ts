import { it, expect, beforeAll } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { getFloorThread, messageCustomerFromFloor } from "../../functions/customer/floor-messages.js";
import { getMyMessages } from "../../functions/customer/office-messages.js";

const db = getFirestore();
beforeAll(() => { if (!process.env["FIRESTORE_EMULATOR_HOST"] || !process.env["GCLOUD_PROJECT"]?.startsWith("demo-")) throw new Error("demo emulator required"); });

let n = 0;
const staff = (tenantId: string, studioId: string) => ({ uid: `fm-s-${n++}`, token: { role: "studio", tenantId, studioId } });
const call = (fn: { run: (r: never) => Promise<unknown> }, data: unknown, a: object) =>
  fn.run({ data, auth: a, rawRequest: { headers: {}, ip: `10.1.0.${n++ % 250}` } } as never) as Promise<any>;

async function setup(onApp = true) {
  const tenantId = `fm-t-${Date.now()}-${n++}`, uid = `fm-c-${n++}`, now = new Date().toISOString();
  await db.collection("customers").doc(uid).set({ id: uid, tenantId, ...(onApp ? { authUid: uid } : {}), name: "Arjun Mehta", phone: "+919800000222", createdAt: now });
  const job = async (id: string, status: string, updatedAt = now, studioId = "s1") => { await db.collection("jobs").doc(id).set({ id, tenantId, studioId, customerId: uid, status, updatedAt, createdAt: now }); return id; };
  return { tenantId, uid, job };
}

it("staff at the car's studio read the thread and send a message that the customer sees", async () => {
  const s = await setup();
  const jobId = await s.job(`fm-j-${n++}`, "IN_PROGRESS");
  const me = staff(s.tenantId, "s1");
  const empty = await call(getFloorThread, { jobId }, me);
  expect(empty).toMatchObject({ customerFirstName: "Arjun", onApp: true, messages: [] });
  await call(messageCustomerFromFloor, { jobId, text: "Your Thar is ready. Come any time before 8." }, me);
  const after = await call(getFloorThread, { jobId }, me);
  expect(after.messages).toHaveLength(1);
  expect(after.messages[0]).toMatchObject({ from: "office", text: "Your Thar is ready. Come any time before 8." });
  const mine = await call(getMyMessages, {}, { uid: s.uid, token: { role: "customer", tenantId: s.tenantId, studioId: null } });
  expect(mine.messages.map((m: any) => m.text)).toEqual(["Your Thar is ready. Come any time before 8."]);
  const audit = await db.collection("auditLog").where("entityId", "==", s.uid).where("action", "==", "customer.message_sent").get();
  expect(audit.docs[0]?.data().metadata).toMatchObject({ jobId, from: "floor" });
});

it("refuses another studio, a cancelled or long-closed visit, and a customer who is not on the app", async () => {
  const s = await setup();
  const live = await s.job(`fm-j-${n++}`, "IN_PROGRESS");
  await expect(call(getFloorThread, { jobId: live }, staff(s.tenantId, "s2"))).rejects.toThrow(/another studio/);
  await expect(call(getFloorThread, { jobId: live }, staff("other-tenant", "s1"))).rejects.toThrow();
  const cancelled = await s.job(`fm-j-${n++}`, "CANCELLED");
  await expect(call(messageCustomerFromFloor, { jobId: cancelled, text: "Hello there" }, staff(s.tenantId, "s1"))).rejects.toThrow(/visit is closed/);
  const old = await s.job(`fm-j-${n++}`, "DELIVERED", new Date(Date.now() - 3 * 86_400_000).toISOString());
  await expect(call(getFloorThread, { jobId: old }, staff(s.tenantId, "s1"))).rejects.toThrow(/visit is closed/);
  const recent = await s.job(`fm-j-${n++}`, "DELIVERED", new Date(Date.now() - 86_400_000).toISOString());
  expect((await call(getFloorThread, { jobId: recent }, staff(s.tenantId, "s1"))).onApp).toBe(true);

  const off = await setup(false);
  const jobId = await off.job(`fm-j-${n++}`, "IN_PROGRESS");
  expect((await call(getFloorThread, { jobId }, staff(off.tenantId, "s1"))).onApp).toBe(false);
  await expect(call(messageCustomerFromFloor, { jobId, text: "Hello there" }, staff(off.tenantId, "s1"))).rejects.toThrow(/not on the app/);
});
