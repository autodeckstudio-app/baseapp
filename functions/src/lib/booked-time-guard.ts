// No online payment is asked for a visit whose booked time has passed while the car is not here (owner, 25 Dec 2026).
import type { Firestore } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";
import { bookedTimePassed, type Booking } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";

export const TIME_PASSED = "The booked time has passed and the car is not here yet. Check the car in, or move the visit to a later time, then pay.";

export async function assertBookedTimeOpen(db: Firestore, bookingId: string | null | undefined, jobStatus: string | null | undefined, method: string): Promise<void> {
  if (!bookingId || method !== "razorpay_payment_link") return;
  const b = (await db.collection(COLLECTIONS.bookings()).doc(bookingId).get()).data() as Booking | undefined;
  if (!b || !bookedTimePassed(b, jobStatus)) return;
  // The booking can lag behind its job card for a moment at arrival, so the job card has the last word.
  const status = jobStatus ?? (await db.collection(COLLECTIONS.jobs()).where("bookingId", "==", bookingId).limit(1).get()).docs[0]?.data()["status"] as string | undefined;
  if (bookedTimePassed(b, status)) throw new HttpsError("failed-precondition", TIME_PASSED);
}
