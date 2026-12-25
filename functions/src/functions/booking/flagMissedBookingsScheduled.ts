// At daily close IST: auto-cancel still-unarrived bookings, once per slot.
// onSchedule has no public endpoint. See lib/missed-bookings.ts.
import { onSchedule } from "firebase-functions/v2/scheduler";
import { getFirestore } from "firebase-admin/firestore";
import { flagMissedBookings } from "../../lib/missed-bookings.js";

export const flagMissedBookingsScheduled = onSchedule(
  { schedule: "0 19,21 * * *", timeZone: "Asia/Kolkata", region: "asia-south1", secrets: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"] },
  async () => {
    await flagMissedBookings(getFirestore());
  },
);
