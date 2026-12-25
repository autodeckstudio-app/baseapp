import { getFirestore } from "firebase-admin/firestore";
import { carLead, type Employee, type ServiceJob } from "@autodeck/core";
import type { AuthorizedUser } from "@autodeck/auth";
import { COLLECTIONS } from "@autodeck/database";

/** The person starting work, as the one who has the car. Null for the office, or when they are not on the staff list. */
export async function leadOf(user: AuthorizedUser): Promise<{ assignedEmployeeId: string; leadName: string } | null> {
  if (user.claims.role !== "studio") return null;
  const snap = await getFirestore().collection(COLLECTIONS.employees()).where("authUid", "==", user.uid).where("tenantId", "==", user.claims.tenantId).where("active", "==", true).limit(1).get();
  const me = snap.docs[0]?.data() as Employee | undefined;
  return me ? { assignedEmployeeId: me.id, leadName: me.name } : null;
}
/** Whoever starts the work has the car, unless someone already does. */
export const takeIfFree = (job: ServiceJob, lead: Awaited<ReturnType<typeof leadOf>>) => (lead && !carLead(job) ? lead : {});
