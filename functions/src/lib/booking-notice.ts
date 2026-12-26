import { HttpsError } from "firebase-functions/v2/https";
import { earliestStart, rulesInForce, type StudioConfig } from "@autodeck/core";

type Kinds = readonly (string | null | undefined)[];
/** The first start a customer can pick. The team and the office book any time that is still to come. */
export const firstStart = (kinds: Kinds, config: StudioConfig, nowMs: number): number => earliestStart(kinds.map((category) => ({ category })), nowMs, rulesInForce(config));

/** A few minutes of grace, so a time they were shown is still theirs after they read and confirm. */
const GRACE = 15 * 60_000;
export function assertNotice(p: { isCustomer: boolean; start: Date; kinds: Kinds; config: StudioConfig; now?: Date }): void {
  if (p.isCustomer && p.start.getTime() < firstStart(p.kinds, p.config, (p.now ?? new Date()).getTime()) - GRACE) throw new HttpsError("failed-precondition", "That time is too close now. Pick a later one.");
}
