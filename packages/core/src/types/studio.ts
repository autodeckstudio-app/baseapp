import type { SavedWarrantyTerms } from "../warranty-card.js";
import type { BookingRuleSet } from "../booking-rule-set.js";
import type { StaffPayTerms } from "../staff-pay.js";
import type { StaffWork } from "../staff-work.js";
import type { InvoiceIssuer } from "../invoice-issuer.js";
import type { BayType } from "./service.js";

export interface Bay {
  id: string;
  tenantId: string;
  studioId: string;
  name: string; // e.g. "Bay 1", "Protection Bay A"
  bayType: BayType;
  active: boolean;
}

export interface OperatingHours {
  dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sunday
  open: string; // "HH:mm" in studio timezone
  close: string;
  closed: boolean;
}

export interface StudioConfig {
  invoiceIssuer?: InvoiceIssuer;
  id: string;
  tenantId: string;
  studioId: string;
  name: string; // e.g. "AutoDeck Ahmedabad" — display name, admin-configurable
  timezone: string; // IANA timezone — "Asia/Kolkata" (India default)
  currency: string; // ISO 4217 — "INR" (India default)
  taxRatePercent: number; // default 18 (GST India)
  taxDescription: string; // "GST 18%"
  operatingHours: OperatingHours[];
  holidays: string[]; // ISO date strings
  vehiclePlateRegex: string; // India format default; tenant-configurable
  slotIntervalMinutes: number; // booking grid granularity
  maxAdvanceBookingDays: number;
  cancellationWindowHours: number;
  bays: Bay[];
  /** Booking and payment rules saved by Office (booking-rule-set.ts). Absent = the starting set. */
  bookingRules?: BookingRuleSet;
  /** How long each film or coating is covered, by service id, as Office saved it (warranty-card.ts). */
  warrantyTerms?: SavedWarrantyTerms;
  updatedAt: string; // ISO timestamp — last admin mutation
}

export type StaffTeam = "studio" | "garage" | "both";
export const STAFF_TEAM_LABEL: Record<StaffTeam, string> = { studio: "Studio", garage: "Garage", both: "Both" };
/** Bay types each team works in. Garage bays are stored as `general`. */
export const TEAM_BAY_TYPES: Record<StaffTeam, readonly string[]> = { studio: ["wash", "protection"], garage: ["general"], both: ["wash", "protection", "general"] };

export interface Employee {
  documentReview?:{revision:string;status:"submitted"|"reviewed"|"needs_resubmission";submittedAt:string;reviewedAt:string|null};
  id: string;
  tenantId: string;
  studioId: string | null; // null for tenant admins (not studio-scoped)
  // Firebase uid of the staff member's Google account. Empty until the
  // person first signs in with the roster email and the role resolver links it.
  authUid: string;
  // Google account email the roster matches on at sign-in (lower-cased).
  // Optional only for records created before Google sign-in.
  email?: string;
  name: string;
  phone: string;
  // The 10-digit mobile number staff sign in with (no +91, no spaces). Set with the PIN.
  phoneKey?: string;
  // True once the office has set a sign-in PIN. The PIN itself is only ever stored hashed, server-side.
  pinSet?: boolean;
  // Every roster entry is staff. Admin is the owner account only, never a roster role.
  role: "studio";
  // Which part of the floor this person works: studio (wash, detailing, protection, modifications),
  // garage, or both. Missing means both. Only changes what the studio app shows first; it never blocks work.
  team?: StaffTeam;
  /** What they do. It sets the team too. Missing means all work. */
  work?: StaffWork | null;
  /** Salary and day off, set by the office. */
  pay?: StaffPayTerms;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  terminatedAt: string | null;
  /** Deleted for good: only the name stays, so finished cars, paid salaries and the record of changes still say who. */
  erasedAt?: string;
}
