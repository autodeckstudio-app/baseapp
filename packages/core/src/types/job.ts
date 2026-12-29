import type{CombinedPaymentSnapshot,BookingTransportSnapshot}from'../combined-checkout.js';
import type { PriceBreakdown } from "./booking.js";
import type { VehicleSnapshot } from "./customer.js";
import type { VehicleCategory } from "./service.js";
import type { CarStay } from "../car-stay.js";
import type { FinalCheckTicks } from "../final-checks.js";
import type { FittedWork, WorkTicks } from "../job-card.js";
import type { QuoteDraftLine } from "../quote-draft.js";

export type JobStatus =
  | "PENDING_VEHICLE"      // Created from booking; vehicle not yet arrived
  | "STANDBY"             // Arrived, waiting without a bay reservation
  | "VEHICLE_RECEIVED"     // Vehicle checked in (or walk-in)
  | "IN_PROGRESS"
  | "QUALITY_CHECK"
  | "READY_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export interface JobStatusHistoryEntry {
  status: JobStatus;
  changedAt: string;
  changedBy: string; // employeeId or adminId
  notes: string | null;
}

export interface CarArrival {
  at: string;
  odometer: number | null; // km
  /** Marks the car already had, in staff's words. Null means none were seen. */
  damage: string | null;
  photo: string | null;
}

export interface ServiceJob {
  /** Store orders whose parts are fitted on this visit. Unpaid ones stop work from starting. */
  storeOrderIds?: string[];
  /** Set only on a job entered afterwards by the office for a service done in the past (no booking, no bay, no notices). */
  pastService?: { serviceDate: string; enteredAt: string; enteredBy: string; note: string | null };
  /** Final checks ticked so far, keyed by check id (see final-checks.ts). Partial saves are normal. */
  finalChecks?: FinalCheckTicks;
  /** Ticks on the job card, keyed by step id (see job-card.ts). A part still on its way carries `waiting`. Staff only. */
  workSteps?: WorkTicks;
  /** What was really put on the paint, by line id. It becomes the car's protection record when the car goes home. */
  fitted?: Record<string, FittedWork>;
  /** The part and labour lines the customer approved, copied here when the repair is booked. */
  workLines?: QuoteDraftLine[];
  /** Work in more than one kind of bay: which bay is kept for each service, in order. */
  bayPlan?: Array<{ serviceId: string; bayId: string; startAt: string; endAt: string }>;
  /** What staff noted when the car came in. The photo is a storage path, read through getPrivateFileUrl. */
  arrival?: CarArrival;
  /** One photo of the finished car, shown to the customer next to the arrival photo. */
  readyPhoto?: { at: string; path: string };
  delayReported?: { at: string; by: string; auditId: string };
  combinedPayment?:CombinedPaymentSnapshot;
  combinedSettlement?:{advancePaymentId:string|null;advanceCapturedPaise:number;balanceDuePaise:number;settlementPaymentId:string|null;settledAt:string|null};
  transportSnapshot?:Readonly<BookingTransportSnapshot>|null;
  /** Display snapshot only; settlement validates linked consumption server-side. */
  membershipWashUsed?: boolean;
  settlementKind?: "membership_covered";
  /** The Club plan this paid wash became the first wash of (club-wash-today.ts). It cannot be refunded on its own while that plan is alive. */
  clubCountedOn?: string;
  invoiceId?: string;
  /** Consolidated unissued obligations, never a legacy job invoice ID. */
  visitInvoiceId?: string;
  /** Explicit staff-created physical visit grouping; never inferred by car/date. */
  visitId?: string;
  id: string;
  tenantId: string;
  studioId: string;
  bookingId: string | null; // null for walk-ins
  customerId: string;
  vehicleId: string;
  // Copy of the car, stamped when the vehicle is permanently deleted (and may be set earlier).
  vehicleSnapshot?: VehicleSnapshot;
  serviceId: string;
  /** Set when the visit has more than one service: main service first, then the extras. Prices are paise snapshots. */
  lines?: Array<{ serviceId: string; name: string; price: number; durationMinutes: number; category?: string }>;
  /** Explicit unfinished-work pause for one physical shared-visit move. */
  visitBayPause?:{at:string;by:string;fromBayId:string}|null;
  /** Mixed-bay booking: ids of its bayReservations (one per scheduled stage). While the car has not arrived, its planned
   *  occupancy is these reservations only (see isReservationBackedPending). */
  bayReservationIds?: string[];
  /** The booking was cancelled while the car was physically in its bay: the bay stays held (heldAfterCancel === true)
   *  until staff explicitly release it. Equality-queryable flag; heldAfterCancelAt records when. */
  heldAfterCancel?: boolean;
  heldAfterCancelAt?: string | null;
  /** How long the car stays with us, and the day it goes home. Absent or null: it goes home when the work is done. */
  stay?: CarStay | null;
  bayReleasedAt?: string;
  bayReleasedBy?: string;
  bayId: string; // empty while on standby
  /** Same as Booking.waitingSince: not on any day's list until a new time is picked. */
  waitingSince?: string | null;
  /** A free look at work we did before: the job it belongs to. Nothing is billed and no new warranty starts. */
  checkOf?: string;
  /** The free check given for this finished job, so a second one is not made while it is open. */
  freeCheck?: { bookingId: string; at: string };
  /** They bring it on this earlier day instead (early-drop.ts). The bay is kept for the booked time all the same. */
  dropOffDay?: string | null;
  /** The car came before its day and stands with us until its time. */
  droppedOffAt?: string | null;
  /** We order a product for this car and no time is picked yet (Booking.order). The car did not miss anything. */
  onOrder?: boolean;
  /** Services whose product is kept on the shelf for this car. Empty once the work has started. */
  shelf?: string[];
  standbyArrivedAt?: string | null;
  standbyAdmittedAt?: string | null;
  /** The staff record of the person who has this car now, see car-lead.ts. */
  assignedEmployeeId: string | null;
  /** Their name, kept with it so every screen can show it. Staff only. */
  leadName?: string | null;
  status: JobStatus;
  statusHistory: JobStatusHistoryEntry[]; // append-only embedded array
  scheduledAt: string; // ISO UTC — booked start time or walk-in creation time
  scheduledDate: string; // "YYYY-MM-DD" in studio TZ — used for date-scoped queries
  // ISO UTC — true service completion instant (buffer-free), computed via
  // computeScheduleEnd from scheduledAt + estimatedDurationMinutes, walking
  // forward across operating days only (multi-day-aware; equals the naive
  // scheduledAt + estimatedDurationMinutes for any service that fits within
  // its start day). The turnover buffer is applied only where occupancy
  // intervals are built (buildOccupiedInterval), never baked in here — this
  // keeps estimatedEndAt directly comparable to Booking.estimatedEndAt.
  estimatedEndAt: string;
  estimatedEndDate: string; // "YYYY-MM-DD" in studio TZ — == scheduledDate unless the job spans multiple days
  estimatedDurationMinutes: number; // snapshotted from service at job creation
  studioNotes: string | null;
  /** A car here for a free check: who has the price now. Absent while the team still has to write it. Staff only. */
  priceStage?: "office" | "customer" | "over" | null;
  additionalWorkDelta: number; // paise — sum of approved ApprovalRequests
  // Server-authoritative price snapshot, resolved at job creation from
  // (service, vehicleCategory) via the shared pricing engine. For a
  // booking-sourced job this is a copy of the booking's own snapshot
  // (computed once, never recomputed); for a walk-in it is computed
  // directly since there is no booking. Immutable after creation — this is
  // the historical truth for payment/invoice, independent of bookingId.
  priceBreakdown: PriceBreakdown;
  /** Set when the car turned out to be another size than booked. */
  carSize?: VehicleCategory;
  totalAmount: number; // paise — equals priceBreakdown.total
  /** Actual receipt register totals. Excess is a separate manual office-return due,
   * never service revenue, store credit or a provider refund. Amounts in paise. */
  offlineSettlement?: { appliedPaise: number; officeReturnDuePaise: number; receiptCount: number };
  /** Cash fact held separately from provider closure/allocation. Presence blocks new collection. */
  cashReconciliationId?: string;
  /** The office let this car go home before the money came in. It stays on "To collect" until it is paid. */
  payLater?: { at: string; by: string; note: string | null };
  paymentStatus: "unpaid" | "partial" | "paid" | "refunded";
  isWalkIn: boolean;
  createdAt: string;
  updatedAt: string;
  sealedAt: string | null; // set on DELIVERED
}

export type ApprovalStatus = "pending" | "approved" | "rejected" | "expired" | "cancelled";

// Mid-job additional-work approval (Phase 3). The additional work is always
// an existing catalogue Service selected by studio/admin — never a
// free-typed price — so unitPrice/priceImpact are always server-computed via
// the same pricing engine used for bookings (calculatePrice), never trusted
// from the client. originalAmount/newTotal are frozen at creation time so
// the customer sees a coherent before/after even if other approvals resolve
// in between. Approving increments ServiceJob.additionalWorkDelta/
// totalAmount — the original Booking/Job priceBreakdown snapshot is never
// rewritten (doc06 §6.4 Rule 1).
export interface ApprovalRequest {
  id: string;
  tenantId: string;
  studioId: string;
  jobId: string;
  bookingId: string | null; // SNAPSHOT — job's booking, if any (null for walk-ins)
  customerId: string;
  vehicleId: string; // SNAPSHOT — for display without re-reading the job
  requestedBy: string; // uid of the studio/admin user who created it
  reason: string; // free text — why this work is needed
  serviceId: string; // the additional service, selected from the catalogue
  serviceName: string; // SNAPSHOT
  /** Garage extra work typed by staff (parts and labour, paise before tax). serviceId is GARAGE_EXTRA_SERVICE_ID then. */
  lines?: { kind: "part" | "labour"; label: string; amountPaise: number }[];
  quantity: number; // >= 1
  unitPrice: number; // paise — from the pricing engine, per unit
  priceImpact: number; // paise — unitPrice * quantity
  timeImpactMinutes: number; // estimatedDurationMinutes * quantity
  originalAmount: number; // paise — job.totalAmount at request creation
  newTotal: number; // paise — originalAmount + priceImpact
  /** The car is this size, not the one booked. The request changes the price only: no extra work to do or tick. */
  carSize?: VehicleCategory;
  photos: string[]; // Storage paths under the job's own photos
  status: ApprovalStatus;
  respondedAt: string | null;
  respondedBy: string | null; // customerId (approve/reject) or studio/admin uid (cancel)
  expiresAt: string; // APPROVAL_EXPIRY_HOURS from creation
  createdAt: string;
}
