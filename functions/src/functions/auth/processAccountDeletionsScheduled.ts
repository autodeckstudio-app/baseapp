import { onSchedule } from "firebase-functions/v2/scheduler";
import { logger } from "firebase-functions/v2";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { getStorage } from "firebase-admin/storage";
import { processDueAccountDeletions } from "../../lib/account-deletions.js";

/** Daily at 02:30 IST. See lib/account-deletions.ts for what is erased and what is kept. */
export const processAccountDeletionsScheduled = onSchedule(
  { schedule: "30 2 * * *", timeZone: "Asia/Kolkata", region: "asia-south1", timeoutSeconds: 540 },
  async () => {
    const outcome = await processDueAccountDeletions({ db: getFirestore(), auth: getAuth(), bucket: getStorage().bucket() });
    if (outcome.failed) logger.error("Account deletion failed", outcome);
    else logger.info("Account deletions", outcome);
  },
);
