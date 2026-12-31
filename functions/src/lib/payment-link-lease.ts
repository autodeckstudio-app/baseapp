import type { Firestore, Transaction } from "firebase-admin/firestore";
import { FieldValue } from "firebase-admin/firestore";
import type { Payment } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import type { AdvanceLinkDeps } from "./advance-link.js";

/** Gift and Club payments take the "only one link at a time" claim, and store the link, in exactly the same way. */
export function paymentLinkLease(db: Firestore, paymentId: string, opts: {
  /** Reads the payment again and refuses if it can no longer be paid. */
  assertPayable: (tx: Transaction) => Promise<Payment>;
  /** The claim a checkout opened on another device leaves behind. */
  checkoutLease: string;
  checkoutBusy: string;
}): Pick<AdvanceLinkDeps, "claimCreate" | "patch" | "markAmbiguous"> {
  const ref = db.collection(COLLECTIONS.payments()).doc(paymentId);
  return {
    claimCreate: (leaseId, knownLinkId) => db.runTransaction(async tx => {
      const p = await opts.assertPayable(tx);
      // Never mint a link over a Standard Checkout order created on another device.
      if (p.linkCreateLeaseId === opts.checkoutLease || (p.razorpayOrderId && !p.razorpayPaymentLinkId)) throw new Error(opts.checkoutBusy);
      if (p.linkCreateLeaseId && p.linkCreateLeaseId !== leaseId) return { kind: "held" as const, ambiguous: !!p.orderAmbiguous };
      if (p.razorpayPaymentLinkId && p.razorpayPaymentLinkId !== knownLinkId) return { kind: "linked" as const, linkId: p.razorpayPaymentLinkId };
      tx.update(ref, { linkCreateLeaseId: leaseId, orderAmbiguous: true, updatedAt: new Date().toISOString() }); return { kind: "acquired" as const };
    }),
    patch: patch => db.runTransaction(async tx => {
      const p = (await tx.get(ref)).data() as Payment;
      const history = { ...(patch.razorpayOrderId ? { priorOrderIds: FieldValue.arrayUnion(patch.razorpayOrderId) } : {}), priorLinkIds: FieldValue.arrayUnion(patch.razorpayPaymentLinkId) };
      if (p.razorpayPaymentLinkId && p.razorpayPaymentLinkId !== patch.razorpayPaymentLinkId) { tx.update(ref, history); return { bound: false as const, winnerLinkId: p.razorpayPaymentLinkId }; }
      tx.update(ref, { paymentUrl: patch.paymentUrl, razorpayPaymentLinkId: patch.razorpayPaymentLinkId, razorpayOrderId: patch.razorpayOrderId,
        ...(patch.superseded?.linkId ? { priorLinkIds: FieldValue.arrayUnion(patch.superseded.linkId) } : {}),
        ...(patch.superseded?.orderId ? { priorOrderIds: FieldValue.arrayUnion(patch.superseded.orderId) } : {}),
        orderAmbiguous: false, linkCreateLeaseId: null, updatedAt: new Date().toISOString() }); return { bound: true as const };
    }),
    markAmbiguous: orderAmbiguous => ref.update({ orderAmbiguous }).then(() => undefined),
  };
}
