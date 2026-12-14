// Staff/admin swap the main service on one job before any work, payment or
// invoice exists. Pure: takes the stored job and the new catalogue service,
// returns the new main line, price snapshot, total and duration. Never writes
// the catalogue or the price sheet. The server function re-checks every guard
// that needs a database read (status, payments, invoices, bay, visit, quote).
import { customerServiceName, isSizePriced, type PriceBreakdown, type Service } from "@autodeck/core";
import { calculatePrice, calculateTax } from "./pricing.js";
import { PRICE_EDIT_MAX_PAISE, PRICE_EDIT_MIN_TOTAL_PAISE } from "./job-price-override.js";

export type JobLine = { serviceId: string; name: string; price: number; durationMinutes: number };

export interface ServiceChangeJob {
  serviceId: string;
  additionalWorkDelta: number;
  priceBreakdown: PriceBreakdown;
  lines?: JobLine[];
  estimatedDurationMinutes: number;
}
export type ServiceChangeService = Pick<Service, "id" | "name" | "basePrice" | "category" | "vehicleCategoryPricing" | "estimatedDurationMinutes">;
export interface ServiceChangePlan {
  serviceId: string;
  mainLine: JobLine;
  lines: JobLine[];
  priceBreakdown: PriceBreakdown;
  totalAmount: number;
  /** The whole visit: new main service plus every extra line kept on the job. */
  estimatedDurationMinutes: number;
  changes: Array<{ label: string; from: string; to: string; fromPaise: number; toPaise: number }>;
}

const ok = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0 && n <= PRICE_EDIT_MAX_PAISE;
const bad = (m: string): never => { throw new Error(m); };

/** Minutes of work for a service on this car: the catalogue duration plus the size rule's extra minutes, applied only where size also prices the work. */
export function serviceMinutes(service: Pick<Service, "category" | "vehicleCategoryPricing" | "estimatedDurationMinutes">, vehicleCategory: PriceBreakdown["vehicleCategory"]): number {
  const rule = isSizePriced(service.category) ? service.vehicleCategoryPricing.find((r) => r.vehicleCategory === vehicleCategory) : undefined;
  const minutes = service.estimatedDurationMinutes + (rule?.additionalMinutes ?? 0);
  if (!Number.isSafeInteger(minutes) || minutes <= 0) bad("This service has no usable duration. Ask the office to fix the catalogue.");
  return minutes;
}

export function planServiceChange(job: ServiceChangeJob, service: ServiceChangeService, input: { pricePaise?: number }): ServiceChangePlan {
  if (service.id === job.serviceId) bad("That is already this job's service.");
  const pb = job.priceBreakdown;
  if ((pb.membershipDiscount ?? 0) !== 0 || pb.membershipDiscountPercent !== null) bad("Membership discounts are not editable here.");
  if (pb.pickupFee !== 0 || pb.dropFee !== 0) bad("Jobs with pickup or drop fees need office review before the service changes.");
  if (pb.roundOffPaise !== undefined) bad("This job has a combined payment. Ask the office to review before changing the service.");
  if (pb.currency !== "INR") bad("Only INR prices can be changed.");

  // Never trust a client total: either the counter's typed main-line price, or the catalogue price for this car.
  let mainPaise: number;
  if (input.pricePaise !== undefined) {
    if (!ok(input.pricePaise)) bad("Enter a valid price for the new service.");
    mainPaise = input.pricePaise;
  } else {
    const priced = calculatePrice({ basePrice: service.basePrice, vehicleCategory: pb.vehicleCategory, serviceCategory: service.category, vehicleCategoryPricing: service.vehicleCategoryPricing, taxRatePercent: pb.taxRatePercent, taxDescription: pb.taxDescription, currency: pb.currency });
    mainPaise = priced.basePrice + priced.scopeAdjustment;
    if (!ok(mainPaise)) bad("The catalogue price for this service needs office review.");
  }

  // Extras booked alongside (add-ons) ride on unchanged; tax keeps the job's own snapshot.
  const addOnTotal = pb.addOns.reduce((s, a) => s + a.price, 0);
  const subtotal = mainPaise + addOnTotal;
  const tax = calculateTax(subtotal, pb.taxRatePercent);
  const priceBreakdown: PriceBreakdown = { ...pb, basePrice: mainPaise, scopeAdjustment: 0, subtotal, membershipDiscount: null, membershipDiscountPercent: null, pickupFee: 0, dropFee: 0, tax, total: subtotal + tax };
  const totalAmount = priceBreakdown.total + job.additionalWorkDelta;
  if (!Number.isSafeInteger(totalAmount) || totalAmount < PRICE_EDIT_MIN_TOTAL_PAISE) bad("The job total must stay at Rs 1 or more.");

  const minutes = serviceMinutes(service, pb.vehicleCategory);
  const name = customerServiceName(service.name);
  const mainLine: JobLine = { serviceId: service.id, name, price: mainPaise, durationMinutes: minutes };
  const old = job.lines?.[0];
  if (job.lines && job.lines.length > 0 && old!.serviceId !== job.serviceId) bad("This job's service lines need office review.");
  const extras = job.lines ? job.lines.slice(1) : [];
  if (extras.some((l) => l.serviceId === service.id)) bad("That service is already on this job as an extra. Remove it first or choose another.");
  const lines = [mainLine, ...extras];
  const estimatedDurationMinutes = minutes + extras.reduce((s, l) => s + l.durationMinutes, 0);

  const fromPaise = pb.basePrice + pb.scopeAdjustment;
  return {
    serviceId: service.id,
    mainLine,
    lines,
    priceBreakdown,
    totalAmount,
    estimatedDurationMinutes,
    changes: [{ label: "Main service", from: old?.name ?? job.serviceId, to: name, fromPaise, toPaise: mainPaise }],
  };
}
