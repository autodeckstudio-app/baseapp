/** exportOldMessages / deleteOldMessages (launch plan Phase 2): export the retired chat, then delete it. */
import { describe, it, expect, beforeAll } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { exportOldMessages, deleteOldMessages } from "../../functions/old-messages/old-messages";

const db = getFirestore();
const T = "old-msg-tenant";
const auth = (role: string, tenantId = T) => ({ uid: `${role}-om`, token: { role, tenantId, studioId: null }, rawToken: "test" });
type Exp = { rows: Array<{ id: string; text: string; senderName: string }>; next: string | null; total: number };
const exp = (a: unknown, data: unknown = {}) => exportOldMessages.run({ auth: a, data } as never) as Promise<Exp>;
const del = (a: unknown, data: unknown) => deleteOldMessages.run({ auth: a, data } as never) as Promise<{ deleted: number; remaining: number }>;
const CONFIRM = "DELETE OLD MESSAGES";

beforeAll(async () => {
  for (let i = 0; i < 3; i++) {
    await db.doc(`jobMessages/om-${i}`).set({
      id: `om-${i}`, tenantId: T, studioId: "s1", jobId: "j1", customerId: "c1",
      sender: i % 2 ? "studio" : "customer", senderName: i % 2 ? "Ravi" : null, text: `hello ${i}`, createdAt: `2026-10-0${i + 1}T10:00:00Z`,
    });
  }
  await db.doc("jobMessages/om-other").set({ id: "om-other", tenantId: "elsewhere", text: "not ours" });
});

describe("old messages export and delete", () => {
  it("only the owner (superadmin) may export or delete", async () => {
    for (const role of ["admin", "studio", "customer"]) {
      await expect(exp(auth(role))).rejects.toMatchObject({ code: "permission-denied" });
      await expect(del(auth(role), { confirm: CONFIRM, exportedCount: 99 })).rejects.toMatchObject({ code: "permission-denied" });
    }
  });

  it("exports every message of the owner's tenant only, with a total, and audit-logs it", async () => {
    const r = await exp(auth("superadmin"));
    expect(r.rows.map((x) => x.id)).toEqual(["om-0", "om-1", "om-2"]);
    expect(r.total).toBe(3);
    expect(r.next).toBeNull();
    expect(r.rows[0]!.senderName).toBe("");
    const logs = await db.collection("auditLog").where("action", "==", "data.old_messages_exported").get();
    expect(logs.size).toBeGreaterThan(0);
  });

  it("refuses to delete without the exact confirm words, or if fewer were downloaded than exist", async () => {
    await expect(del(auth("superadmin"), { confirm: "yes", exportedCount: 3 })).rejects.toMatchObject({ code: "invalid-argument" });
    await expect(del(auth("superadmin"), { confirm: CONFIRM, exportedCount: 2 })).rejects.toMatchObject({ code: "failed-precondition" });
    expect((await db.collection("jobMessages").where("tenantId", "==", T).get()).size).toBe(3);
  });

  it("deletes the tenant's messages after a full export, leaves other tenants alone, and audit-logs it", async () => {
    const r = await del(auth("superadmin"), { confirm: CONFIRM, exportedCount: 3 });
    expect(r).toEqual({ deleted: 3, remaining: 0 });
    expect((await db.collection("jobMessages").where("tenantId", "==", T).get()).size).toBe(0);
    expect((await db.doc("jobMessages/om-other").get()).exists).toBe(true);
    const logs = await db.collection("auditLog").where("action", "==", "data.old_messages_deleted").get();
    expect(logs.size).toBe(1);
    expect((await del(auth("superadmin"), { confirm: CONFIRM, exportedCount: 0 })).deleted).toBe(0);
  });
});
