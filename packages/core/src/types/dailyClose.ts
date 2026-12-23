export type DailyCloseStatus = "CLOSED";

/**
 * End-of-day cash reconciliation for one studio and business date
 * (Asia/Kolkata). Document id is deterministic: tenantId__studioId__date.
 * Expected figures are computed server-side from completed payments and
 * recorded expenses; the admin enters the counted cash drawer total.
 */
export interface DailyClose {
  /** Separate actual service-return flows, never a rewrite of gross receipts. */
  serviceReturnsPaise?: number;
  cashServiceReturnsPaise?: number;
  onlineServiceReturnsPaise?: number;
  /** Refunds paid back that day (any method) and the cash part. Absent on days closed before Dec 2026. */
  refundsPaidPaise?: number;
  cashRefundsPaidPaise?: number;
  id: string;
  tenantId: string;
  studioId: string;
  date: string; // YYYY-MM-DD
  status: DailyCloseStatus;
  // Computed at close time
  expectedCashPaise: number; // gross cash receipts minus cash expenses and actual cash returns
  upiPaise: number;
  cardPaise: number;
  bankTransferPaise: number;
  totalRevenuePaise: number; // all payments received that day, before refunds
  expensesPaise: number; // all expenses recorded that day (any method)
  paymentCount: number;
  expenseCount: number;
  // Entered by the admin
  countedCashPaise: number;
  variancePaise: number; // countedCashPaise - expectedCashPaise
  notes: string | null;
  closedBy: string; // auth uid
  closedAt: string; // ISO
  closeCount: number; // 1 on first close, increments on each re-close
  updatedAt: string; // ISO
}
