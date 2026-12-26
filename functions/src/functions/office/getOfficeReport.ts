import {readVisitReturnLedger,visitReturnLedgerTotals} from '../../lib/visit-return-ledger.js';
import {readVisitOnlineLedger,visitOnlineLedgerTotals} from '../../lib/visit-online-ledger.js';
import {readOfflineLedger,offlineLedgerTotals} from "../../lib/offline-ledger.js";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { comingBack, spentAs, type Expense, type Membership, type ServiceJob } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertStudio } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { getOfficeReportSchema } from "../../schemas/office.js";
import { utcToLocalDate } from "../../lib/schedule.js";
import { PAYMENT_MONEY_CAP, istPeriod, readReceivedPayments, readRefundsPaid, refundTotals } from "../../lib/payment-money.js";
import { refundsOwed } from "../../lib/refunds-owed.js";
import { billedByKind, readMonthBills } from "../../lib/month-bills.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";

// Admin-only read: monthly Office report. Revenue by method and by day,
// expenses by category, job throughput — one call per month, computed from
// the same payment/expense sources as Daily Close so numbers always agree.
export const getOfficeReport = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(getOfficeReportSchema, request.data);
  assertStudio(user, data.studioId, "Report");
  await enforceRateLimit(subjectFrom(user), "office.report");

  const db = getFirestore();
  const tenantId = user.claims.tenantId;

  // Jobs are read by date alone (built-in indexes) and scoped below, so an old month is never cut short.
  const period = istPeriod(data.month);
  const [payments, refunds, expensesSnap, createdSnap, changedSnap, joinedSnap] = await Promise.all([
    readReceivedPayments(db, tenantId, data.studioId, data.month),
    readRefundsPaid(db, tenantId, data.studioId, data.month),
    db.collection(COLLECTIONS.expenses())
      .where("tenantId", "==", tenantId)
      .where("studioId", "==", data.studioId)
      .where("month", "==", data.month)
      .limit(PAYMENT_MONEY_CAP + 1)
      .get(),
    db.collection(COLLECTIONS.jobs()).where("createdAt", ">=", period.from).where("createdAt", "<", period.to).limit(PAYMENT_MONEY_CAP + 1).get(),
    db.collection(COLLECTIONS.jobs()).where("updatedAt", ">=", period.from).limit(PAYMENT_MONEY_CAP + 1).get(),
    db.collection(COLLECTIONS.memberships()).where("activatedAt", ">=", period.from).where("activatedAt", "<", period.to).limit(PAYMENT_MONEY_CAP).get(),
  ]);
  if ([expensesSnap, createdSnap, changedSnap].some((s) => s.size > PAYMENT_MONEY_CAP)) {
    throw new HttpsError("resource-exhausted", "Too many records for one report. No part total is shown.");
  }
  const refunded = refundTotals(refunds);

  const owed = await refundsOwed(db, tenantId, data.studioId);
  let totalRevenuePaise = 0;
  let cashPaise = 0;
  let upiPaise = 0;
  let bankTransferPaise = 0;
  let razorpayPaise = 0;
  let paymentCount = 0;
  const revenueByDay: Record<string, number> = {};

  for (const p of payments) {
    if (!p.completedAt || p.offlineReceiptSettlement) continue;
    const localDate = utcToLocalDate(new Date(p.completedAt), "Asia/Kolkata");
    paymentCount += 1;
    totalRevenuePaise += p.amount;
    revenueByDay[localDate] = (revenueByDay[localDate] ?? 0) + p.amount;
    if (p.method === "cash") cashPaise += p.amount;
    else if (p.method === "upi_manual") upiPaise += p.amount;
    else if (p.method === "bank_transfer") bankTransferPaise += p.amount;
    else razorpayPaise += p.amount;
  }

  const offline = offlineLedgerTotals(await readOfflineLedger(db,tenantId,data.studioId),data.month);
  totalRevenuePaise += offline.appliedPaise; cashPaise += offline.cashPaise; upiPaise += offline.upiPaise; bankTransferPaise += offline.bankTransferPaise; paymentCount += offline.paymentCount;
  for(const [day,applied] of Object.entries(offline.revenueByDay))revenueByDay[day]=(revenueByDay[day]??0)+applied;
  const online=visitOnlineLedgerTotals(await readVisitOnlineLedger(db,tenantId,data.studioId),data.month);
  totalRevenuePaise+=online.receivedPaise;razorpayPaise+=online.receivedPaise;paymentCount+=online.paymentCount;
  for(const[day,received]of Object.entries(online.receivedByDay))revenueByDay[day]=(revenueByDay[day]??0)+received;
  let expensesPaise = 0;
  const expensesByCategory: Record<string, number> = {};
  for (const doc of expensesSnap.docs) {
    const e = doc.data() as Expense;
    expensesPaise += e.amount;
    expensesByCategory[spentAs(e)] = (expensesByCategory[spentAs(e)] ?? 0) + e.amount;
  }

  const monthOf = (iso: string) => utcToLocalDate(new Date(iso), "Asia/Kolkata").slice(0, 7);
  const ours = (docs: typeof createdSnap.docs) => docs.map((d) => d.data() as ServiceJob).filter((j) => j.tenantId === tenantId && j.studioId === data.studioId);
  const jobsCreated = ours(createdSnap.docs).filter((j) => monthOf(j.createdAt) === data.month).length;
  let jobsCompleted = 0;
  let jobsCancelled = 0;
  for (const j of ours(changedSnap.docs)) {
    const last = j.statusHistory[j.statusHistory.length - 1];
    if (!last || monthOf(last.changedAt) !== data.month) continue;
    if (j.status === "DELIVERED") jobsCompleted += 1;
    else if (j.status === "CANCELLED") jobsCancelled += 1;
  }

  const billedByKindPaise = await billedByKind(db, await readMonthBills(db, tenantId, data.studioId, data.month));
  const serviceReturns=visitReturnLedgerTotals(await readVisitReturnLedger(db,tenantId,data.studioId),data.month);

  return {
    // This manual due overlaps legacy refundsOwed. Online due is separate;
    // neither is added twice. Only money actually paid back reduces the net.
    serviceReturns,
    offlineReceivedPaise:offline.receivedPaise,
    offlineReturnsPaise:offline.returnedPaise,
    cashOfflineReturnsPaise:offline.cashReturnedPaise,
    month: data.month,
    studioId: data.studioId,
    totalRevenuePaise,
    cashPaise,
    upiPaise,
    bankTransferPaise,
    razorpayPaise,
    paymentCount,
    revenueByDay,
    expensesPaise,
    expensesByCategory,
    billedByKindPaise,
    // Sales stay on the day they were paid; refunds count on the day the money went back.
    ...refunded,
    netPaise: totalRevenuePaise - refunded.refundsPaidPaise - serviceReturns.returnedPaise - expensesPaise,
    // Open manual refunds owed (running total). Shown beside, never netted into, revenue/net.
    refundsOwedPaise: owed.owedPaise,
    refundsOwedCount: owed.count,
    refundsOwedTruncated: owed.truncated,
    jobsCreated,
    jobsCompleted,
    jobsCancelled,
    // Every visit finished since the month began has changed since then, so the read above holds them all.
    comingBack: { ...comingBack(ours(changedSnap.docs), data.month, Date.now()), clubJoined: joinedSnap.docs.filter((d) => (d.data() as Membership).tenantId === tenantId).length },
  };
});
