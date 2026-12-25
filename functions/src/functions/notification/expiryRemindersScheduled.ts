// Daily 09:00 IST. onSchedule has no public endpoint. See the lib file of each step.
import { onSchedule } from "firebase-functions/v2/scheduler";
import { getFirestore } from "firebase-admin/firestore";
import { sendExpiryReminders } from "../../lib/expiry-reminders.js";
import { sendMembershipReminders } from "../../lib/membership-reminders.js";
import { cancelUncollectedStoreOrders } from "../../lib/store-uncollected.js";
import { sendMoneyToCollectAlert } from "../../lib/money-to-collect.js";
import { sendGiftReminders } from "../../lib/gift-reminders.js";
import { markAppCustomers } from "../../lib/app-customers.js";
import { closeForgottenDays } from "../../lib/staff-days.js";

export const expiryRemindersScheduled = onSchedule(
  { schedule: "0 9 * * *", timeZone: "Asia/Kolkata", region: "asia-south1" },
  async () => {
    const db = getFirestore();
    // One step failing must not silence the others. The run still ends as failed, so the fault shows.
    const failed: unknown[] = [];
    for (const step of [sendMoneyToCollectAlert, sendExpiryReminders, sendMembershipReminders, sendGiftReminders, cancelUncollectedStoreOrders, (d: typeof db) => closeForgottenDays(d), markAppCustomers]) {
      try { await step(db); } catch (e) { failed.push(e); }
    }
    if (failed.length) throw new AggregateError(failed, `${failed.length} daily step(s) failed.`);
  },
);
