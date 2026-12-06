import { COLLECTIONS } from "@autodeck/database";

export type ContactFlagKind = "customer_duplicate_contact" | "customer_no_gmail";
export interface ContactSubject { id: string; tenantId: string; email?: string | null | undefined; phone?: string | null | undefined }

/** Login is Gmail only, so a profile without a Gmail address needs a look. */
export function isGmail(email: string | null | undefined): boolean {
  return /^[^@\s]+@(gmail|googlemail)\.com$/i.test((email ?? "").trim());
}

/** Pure rule: which flags a profile earns, given the other profiles that share its phone or email. */
export function contactFlagKinds(subject: ContactSubject, others: ContactSubject[]): ContactFlagKind[] {
  const kinds: ContactFlagKind[] = [];
  const email = (subject.email ?? "").trim().toLowerCase();
  const phone = (subject.phone ?? "").trim();
  const dup = others.some((o) => o.id !== subject.id && ((email && (o.email ?? "").trim().toLowerCase() === email) || (phone && (o.phone ?? "").trim() === phone)));
  if (dup) kinds.push("customer_duplicate_contact");
  if (!isGmail(subject.email)) kinds.push("customer_no_gmail");
  return kinds;
}

type Snap = { docs: { id: string; data: () => Record<string, unknown> | undefined }[] };
interface Db {
  collection: (name: string) => {
    where: (f: string, op: string, v: unknown) => { limit: (n: number) => { get: () => Promise<Snap> } };
    doc: (id: string) => { set: (d: Record<string, unknown>) => Promise<unknown>; delete: () => Promise<unknown> };
  };
}

/**
 * Flags a profile for the office. It never blocks sign-up and never edits the
 * customer. Best effort: a failure here must not break sign-in.
 */
export async function flagCustomerContact(db: Db, subject: ContactSubject): Promise<ContactFlagKind[]> {
  try {
    const customers = db.collection(COLLECTIONS.customers());
    const others: ContactSubject[] = [];
    for (const [field, value] of [["email", (subject.email ?? "").trim().toLowerCase()], ["phone", (subject.phone ?? "").trim()]] as const) {
      if (!value) continue;
      const snap = await customers.where(field, "==", value).limit(6).get();
      for (const d of snap.docs) {
        const x = d.data() ?? {};
        if (d.id !== subject.id && !x["deletedAt"]) others.push({ id: d.id, tenantId: String(x["tenantId"] ?? ""), email: x["email"] as string | undefined, phone: x["phone"] as string | undefined });
      }
    }
    const kinds = contactFlagKinds(subject, others);
    const alerts = db.collection(COLLECTIONS.staffAlerts());
    const all: [ContactFlagKind, string][] = [["customer_duplicate_contact", `customer_dup_${subject.id}`], ["customer_no_gmail", `customer_nogmail_${subject.id}`]];
    for (const [kind, id] of all) {
      if (kinds.includes(kind)) await alerts.doc(id).set({ id, kind, tenantId: subject.tenantId, studioId: null, customerId: subject.id, createdAt: new Date().toISOString() });
      else await alerts.doc(id).delete();
    }
    return kinds;
  } catch {
    return [];
  }
}
