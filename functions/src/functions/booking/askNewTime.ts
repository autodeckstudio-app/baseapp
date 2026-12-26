// "We can't do these": a closed day, a power cut, a bay that broke. The admin picks the cars, and every customer is asked for
// a new time at once. Each booking stays, frees its bay, and can be let go with everything back (cancel-charge.ts).
import { onCall } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { logger } from "firebase-functions/v2";
import type { Booking, Payment, ServiceJob } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertStudio } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { askNewTimeSchema } from "../../schemas/booking.js";
import { planKeep } from "../../lib/missed-bookings.js";
import { isOpenOnline, writeClosedPayment } from "../../lib/close-open-payments.js";
import { unresolvedCancel } from "../../lib/waiting-cancel.js";
import { getPaymentProvider } from "../../lib/razorpay-provider.js";

type Left = { bookingId: string; why: string };

export const askNewTime = onCall({ region: "asia-south1", invoker: "public", secrets: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"], enforceAppCheck: shouldEnforceAppCheck() }, async (request): Promise<{ asked: string[]; left: Left[] }> => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(askNewTimeSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "booking.askNewTime");

  const db = getFirestore(), asked: string[] = [], left: Left[] = [];
  for (const bookingId of [...new Set(data.bookingIds)]) {
    const ref = db.collection(COLLECTIONS.bookings()).doc(bookingId), links: string[] = [];
    let why: string | null;
    try {
      why = await db.runTransaction(async (tx): Promise<string | null> => {
        links.length = 0;
        const now = new Date().toISOString(), b = (await tx.get(ref)).data() as Booking | undefined;
        if (!b || b.tenantId !== user.claims.tenantId || b.studioId !== data.studioId) return "Booking not found";
        assertStudio(user, b.studioId, "Booking");
        if (b.waitingSince) return b.movedByUs ? null : "Already waiting for a new time";
        if (b.visitId) return "A shared visit: move it from its own page";
        if (b.status !== "CONFIRMED") return "Not confirmed any more";
        if (b.droppedOffAt) return "The car is already here";
        if (unresolvedCancel(b)) return "The customer asked to cancel";
        const jobs = (await tx.get(db.collection(COLLECTIONS.jobs()).where("bookingId", "==", bookingId))).docs;
        if (jobs.some((d) => !["PENDING_VEHICLE", "CANCELLED"].includes((d.data() as ServiceJob).status))) return "The car is already here";
        const open = (await tx.get(db.collection(COLLECTIONS.payments()).where("bookingId", "==", bookingId).limit(50))).docs.map((d) => d.data() as Payment).filter(isOpenOnline);
        const write = await planKeep(tx, db, ref, b, jobs, user, now, true);
        for (const p of open) { writeClosedPayment(tx, db, p, user, now); if (p.razorpayPaymentLinkId) links.push(p.razorpayPaymentLinkId); }
        write();
        return null;
      });
    } catch (e) {
      // One booking that cannot be changed now never holds back the others.
      logger.error("New time could not be asked", { bookingId, error: e instanceof Error ? e.message : String(e) });
      why = "Could not be changed. Try again";
    }
    if (why) { left.push({ bookingId, why }); continue; }
    asked.push(bookingId);
    for (const link of links) {
      try { await getPaymentProvider().cancelPaymentLink(link); }
      catch (e) { logger.warn("Payment link of a moved booking could not be closed", { bookingId, error: e instanceof Error ? e.message : String(e) }); }
    }
  }
  return { asked, left };
});
