// A Club plan is paid online, at the counter, by a UPI claim or as an upgrade. Every way ends in one payment record, so
// the bill is made from there. Only a payment that has just been completed or given back counts: plans sold before this
// existed get no bill by surprise.
import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { getFirestore } from "firebase-admin/firestore";
import type { Payment } from "@autodeck/core";
import { settleClubBill } from "../../lib/club-bill.js";

export const onClubPaymentBill = onDocumentWritten({ document: "payments/{id}", region: "asia-south1", retry: true }, async (event) => {
  const before = event.data?.before.data() as Payment | undefined, after = event.data?.after.data() as Payment | undefined;
  if (after?.targetType !== "membership" || before?.status === after.status) return;
  await settleClubBill(getFirestore(), event.params.id);
});
