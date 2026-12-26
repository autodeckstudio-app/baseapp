import type { Firestore } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";
import { rulesInForce, type StudioConfig } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";

/**
 * What a new plan stores about late Club washes. Staff sell a plan under today's rule. A customer buys under it only when
 * their screen showed it (rulesVersion): an older app keeps the earlier promise, where a cancelled wash always goes back.
 */
export async function clubLateRule(db: Firestore, tenantId: string, shown: number | "staff" | undefined): Promise<{ creditsForgiven?: number }> {
  if (shown === undefined) return {};
  const studios = await db.collection(COLLECTIONS.studioConfig()).where("tenantId", "==", tenantId).limit(1).get();
  const rules = rulesInForce((studios.docs[0]?.data() ?? {}) as Pick<StudioConfig, "bookingRules">);
  if (shown !== "staff" && shown !== rules.version) throw new HttpsError("aborted", "The Club terms were just updated. Look at them again before paying.", { code: "booking_rules_changed" });
  return { creditsForgiven: rules.creditsForgiven };
}
