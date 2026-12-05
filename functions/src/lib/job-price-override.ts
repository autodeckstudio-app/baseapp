// Staff/admin price edit on one job, before any payment or invoice exists.
// Pure: takes the stored job and approved extras, returns the new snapshot.
// Editing an approved extra's price resets that extra to pending re-approval
// (the customer approved a price, not a blank cheque). Never reads the
// catalogue. The server function re-checks every money guard.
import { roundedCombinedBreakdown, type PriceBreakdown } from "@autodeck/core";
import { calculateTax } from "./pricing.js";

export const PRICE_EDIT_MAX_PAISE = 100_000_000; // Rs 10 lakh per line
export const PRICE_EDIT_MIN_TOTAL_PAISE = 100; // a job cannot become free here

type JobLine = { serviceId: string; name: string; price: number; durationMinutes: number };

export interface PriceEditInput {
  mainPaise?: number;
  addOns?: Array<{ id: string; pricePaise: number }>;
  extras?: Array<{ approvalId: string; unitPaise: number }>;
}
export interface PriceEditJob {
  serviceId: string;
  totalAmount: number;
  additionalWorkDelta: number;
  priceBreakdown: PriceBreakdown;
  lines?: JobLine[];
}
export interface PriceEditApproval {
  id: string;
  status: string;
  quantity: number;
  unitPrice: number;
  priceImpact: number;
  originalAmount: number;
  serviceName?: string;
}
export interface PriceEditResult {
  priceBreakdown: PriceBreakdown;
  totalAmount: number;
  additionalWorkDelta: number;
  lines?: JobLine[];
  // Approved extras whose price was edited. Each one is RESET to pending
  // re-approval at the new price: the customer approved the old price, so a
  // new price needs their yes again. Its impact leaves the job total until
  // they re-approve (respondToApproval adds it back).
  resetApprovals: Array<{ id: string; unitPrice: number; priceImpact: number; originalAmount: number; newTotal: number; previousUnitPrice: number }>;
  changes: Array<{ label: string; fromPaise: number; toPaise: number }>;
}

const ok = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0 && n <= PRICE_EDIT_MAX_PAISE;
const bad = (m: string): never => { throw new Error(m); };

export function applyPriceEdit(job: PriceEditJob, approvals: PriceEditApproval[], input: PriceEditInput): PriceEditResult {
  const pb = job.priceBreakdown;
  if ((pb.membershipDiscount ?? 0) !== 0 || pb.membershipDiscountPercent !== null) bad("Membership discounts are not editable here.");
  if (pb.pickupFee !== 0 || pb.dropFee !== 0) bad("Jobs with pickup or drop fees need office review before a price change.");
  if (pb.currency !== "INR") bad("Only INR prices can be edited.");

  const changes: PriceEditResult["changes"] = [];
  let basePrice = pb.basePrice;
  let scopeAdjustment = pb.scopeAdjustment;
  if (input.mainPaise !== undefined) {
    if (!ok(input.mainPaise)) bad("Enter a valid price for the main service.");
    const before = pb.basePrice + pb.scopeAdjustment;
    if (before !== input.mainPaise) {
      changes.push({ label: "Main service", fromPaise: before, toPaise: input.mainPaise });
      basePrice = input.mainPaise;
      scopeAdjustment = 0;
    }
  }

  const addOnEdits = new Map<string, number>();
  for (const e of input.addOns ?? []) {
    if (addOnEdits.has(e.id)) bad("An add-on was listed twice.");
    if (!ok(e.pricePaise)) bad("Enter a valid price for each add-on.");
    addOnEdits.set(e.id, e.pricePaise);
  }
  if (new Set(pb.addOns.map((a) => a.id)).size !== pb.addOns.length) bad("Add-ons need office review before a price change.");
  for (const id of addOnEdits.keys()) if (!pb.addOns.some((a) => a.id === id)) bad("That add-on is not on this job.");
  const addOns = pb.addOns.map((a) => {
    const to = addOnEdits.get(a.id);
    if (to === undefined || to === a.price) return a;
    changes.push({ label: a.name, fromPaise: a.price, toPaise: to });
    return { ...a, price: to };
  });

  const subtotal = basePrice + scopeAdjustment + addOns.reduce((s, a) => s + a.price, 0);
  const tax = calculateTax(subtotal, pb.taxRatePercent);
  let next: PriceBreakdown = { ...pb, basePrice, scopeAdjustment, addOns, subtotal, tax, total: subtotal + tax };
  if (pb.roundOffPaise !== undefined) next = roundedCombinedBreakdown({ ...next, roundOffPaise: 0 });

  const extraEdits = new Map<string, number>();
  for (const e of input.extras ?? []) {
    if (extraEdits.has(e.approvalId)) bad("Added work was listed twice.");
    if (!ok(e.unitPaise)) bad("Enter a valid price for each added service.");
    extraEdits.set(e.approvalId, e.unitPaise);
  }
  const approved = approvals.filter((a) => a.status === "approved");
  if (approved.reduce((s, a) => s + a.priceImpact, 0) !== job.additionalWorkDelta) bad("Approved additions do not reconcile. Office review needed.");
  for (const id of extraEdits.keys()) if (!approved.some((a) => a.id === id)) bad("That added service is not approved on this job.");
  // Edited extras reset to re-approval: they stop counting toward the job
  // total until the customer approves the new price in the app.
  const resetApprovals: PriceEditResult["resetApprovals"] = [];
  let delta = 0;
  for (const a of approved) {
    const to = extraEdits.get(a.id);
    if (to === undefined || to === a.unitPrice) { delta += a.priceImpact; continue; }
    const impact = to * a.quantity;
    if (!Number.isSafeInteger(impact)) bad("That price is too large.");
    changes.push({ label: a.serviceName ?? "Added service", fromPaise: a.unitPrice, toPaise: to });
    resetApprovals.push({ id: a.id, unitPrice: to, priceImpact: impact, originalAmount: 0, newTotal: 0, previousUnitPrice: a.unitPrice });
  }

  if (changes.length === 0) bad("No price was changed.");
  const totalAmount = next.total + delta;
  if (!Number.isSafeInteger(totalAmount) || totalAmount < PRICE_EDIT_MIN_TOTAL_PAISE) bad("The job total must stay at Rs 1 or more.");
  // Display totals on each reset approval: the job total without it, and with it.
  for (const r of resetApprovals) { r.originalAmount = totalAmount; r.newTotal = totalAmount + r.priceImpact; }

  let lines: JobLine[] | undefined;
  if (job.lines) {
    let mainDone = false;
    lines = job.lines.map((l) => {
      if (!mainDone && l.serviceId === job.serviceId) { mainDone = true; return { ...l, price: basePrice + scopeAdjustment }; }
      const to = addOnEdits.get(l.serviceId);
      return to === undefined ? l : { ...l, price: to };
    });
  }
  return { priceBreakdown: next, totalAmount, additionalWorkDelta: delta, ...(lines ? { lines } : {}), resetApprovals, changes };
}
