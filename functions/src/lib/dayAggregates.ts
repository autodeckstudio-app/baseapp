import {readVisitReturnLedger,visitReturnLedgerTotals} from './visit-return-ledger.js';
import {readVisitOnlineLedger,visitOnlineLedgerTotals} from './visit-online-ledger.js';
import {readOfflineLedger,offlineLedgerTotals} from "./offline-ledger.js";
import { getFirestore } from "firebase-admin/firestore";
import type { Expense } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { readReceivedPayments, readRefundsPaid, refundTotals } from "./payment-money.js";
import { refundsOwed } from "./refunds-owed.js";

export interface DayAggregates {
  serviceReturns?: ReturnType<typeof visitReturnLedgerTotals>;
  offlineReturnsPaise?: number;
  cashOfflineReturnsPaise?: number;
  cashPaise: number; // cash received (gross, before cash expenses and refunds)
  upiPaise: number;
  bankTransferPaise: number;
  razorpayPaise: number; // card/netbanking via payment link
  totalRevenuePaise: number;
  paymentCount: number;
  expensesPaise: number; // all recorded expenses for the date
  cashExpensesPaise: number;
  expenseCount: number;
  expectedCashPaise: number; // gross cash less cash expenses and actual cash returns
  /** Refunds paid back on this date, whenever the sale was. Beside the gross figures, never inside them. */
  refundsPaidPaise: number;
  cashRefundsPaidPaise: number;
  refundsPaidCount: number;
  /** OPEN manual refunds owed to customers (running total, not for this date, not netted into any figure above). */
  refundsOwedPaise: number;
  refundsOwedCount: number;
  refundsOwedTruncated: boolean;
}

/**
 * Computes one studio's payment/expense totals for one Asia/Kolkata business
 * date. Shared by Daily Close, the Office dashboard and Reports so every
 * surface shows identical numbers.
 */
export async function dayAggregates(
  tenantId: string,
  studioId: string,
  date: string,
): Promise<DayAggregates> {
  const db = getFirestore();

  const [payments, refunds] = await Promise.all([
    readReceivedPayments(db, tenantId, studioId, date),
    readRefundsPaid(db, tenantId, studioId, date),
  ]);
  const refunded = refundTotals(refunds);

  const agg: DayAggregates = {
    cashPaise: 0,
    upiPaise: 0,
    bankTransferPaise: 0,
    razorpayPaise: 0,
    totalRevenuePaise: 0,
    paymentCount: 0,
    expensesPaise: 0,
    cashExpensesPaise: 0,
    expenseCount: 0,
    expectedCashPaise: 0,
    ...refunded,
    refundsOwedPaise: 0,
    refundsOwedCount: 0,
    refundsOwedTruncated: false,
  };

  for (const p of payments) {
    if (p.offlineReceiptSettlement) continue;
    agg.paymentCount += 1;
    agg.totalRevenuePaise += p.amount;
    if (p.method === "cash") agg.cashPaise += p.amount;
    else if (p.method === "upi_manual") agg.upiPaise += p.amount;
    else if (p.method === "bank_transfer") agg.bankTransferPaise += p.amount;
    else agg.razorpayPaise += p.amount;
  }

  const expensesSnap = await db
    .collection(COLLECTIONS.expenses())
    .where("tenantId", "==", tenantId)
    .where("studioId", "==", studioId)
    .where("date", "==", date)
    .limit(500)
    .get();

  for (const doc of expensesSnap.docs) {
    const e = doc.data() as Expense;
    agg.expenseCount += 1;
    agg.expensesPaise += e.amount;
    if (e.paidVia === "CASH") agg.cashExpensesPaise += e.amount;
  }

  const offline = offlineLedgerTotals(await readOfflineLedger(db,tenantId,studioId),date);
  agg.cashPaise += offline.cashPaise; agg.upiPaise += offline.upiPaise; agg.bankTransferPaise += offline.bankTransferPaise;
  agg.totalRevenuePaise += offline.appliedPaise; agg.paymentCount += offline.paymentCount;
  const online=visitOnlineLedgerTotals(await readVisitOnlineLedger(db,tenantId,studioId),date);
  agg.razorpayPaise+=online.receivedPaise;agg.totalRevenuePaise+=online.receivedPaise;agg.paymentCount+=online.paymentCount;
  agg.offlineReturnsPaise = offline.returnedPaise; agg.cashOfflineReturnsPaise = offline.cashReturnedPaise;
  const serviceReturns=visitReturnLedgerTotals(await readVisitReturnLedger(db,tenantId,studioId),date);
  agg.serviceReturns=serviceReturns;
  agg.expectedCashPaise = agg.cashPaise - agg.cashExpensesPaise - offline.cashReturnedPaise - serviceReturns.cashReturnedPaise - refunded.cashRefundsPaidPaise;
  const owed = await refundsOwed(db, tenantId, studioId);
  agg.refundsOwedPaise = owed.owedPaise; agg.refundsOwedCount = owed.count; agg.refundsOwedTruncated = owed.truncated;
  return agg;
}
