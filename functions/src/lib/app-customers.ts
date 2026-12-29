import { getAuth, type UserRecord } from "firebase-admin/auth";
import type { Firestore } from "firebase-admin/firestore";
import type { Customer } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";

/** When this login began, if anyone ever signed in with it. A login made at the counter has no Google account on it until they do. */
export function firstSignIn(u: Pick<UserRecord, "metadata" | "providerData">): string | null {
  const { creationTime, lastSignInTime } = u.metadata;
  const used = u.providerData.some((p) => p.providerId === "google.com") || Date.parse(lastSignInTime ?? "") > Date.parse(creationTime) + 1000;
  return used ? new Date(creationTime).toISOString() : null;
}

/** An app customer saved without an email gets the one Google has checked, so Office can tell two people apart. */
export async function addGoogleEmails(db: Firestore, tenantId: string, ids?: readonly string[]): Promise<void> {
  const customers = db.collection(COLLECTIONS.customers());
  const docs = ids ? await db.getAll(...ids.map((id) => customers.doc(id))) : (await customers.where("tenantId", "==", tenantId).get()).docs;
  const open = docs.filter((d) => d.get("tenantId") === tenantId && d.get("authUid") && d.get("appSince") && !d.get("email") && !d.get("deletedAt"));
  for (let i = 0; i < open.length; i += 100) {
    const some = open.slice(i, i + 100), batch = db.batch();
    const { users } = await getAuth().getUsers([...new Set(some.map((d) => String(d.get("authUid"))))].map((uid) => ({ uid })));
    const mail = new Map(users.flatMap((u) => (u.email && u.emailVerified ? [[u.uid, u.email.toLowerCase()] as const] : [])));
    for (const d of some) { const email = mail.get(String(d.get("authUid"))); if (email) batch.update(d.ref, { email }, { lastUpdateTime: d.updateTime! }); }
    await batch.commit();
  }
}

/** Marks customers saved before `appSince` existed. Each record is checked once; signing in later marks it by itself. */
export async function markAppCustomers(db: Firestore): Promise<number> {
  const open = (await db.collection(COLLECTIONS.customers()).get()).docs.filter((d) => d.get("appSince") === undefined);
  for (let i = 0; i < open.length; i += 100) {
    const some = open.slice(i, i + 100), batch = db.batch();
    const uids = [...new Set(some.map((d) => String((d.data() as Customer).authUid ?? "")).filter(Boolean))];
    const users = uids.length ? (await getAuth().getUsers(uids.map((uid) => ({ uid })))).users : [];
    const since = new Map(users.map((u) => [u.uid, firstSignIn(u)]));
    for (const d of some) batch.update(d.ref, { appSince: since.get(String(d.get("authUid") ?? "")) ?? null }, d.updateTime ? { lastUpdateTime: d.updateTime } : {});
    await batch.commit();
  }
  return open.length;
}
