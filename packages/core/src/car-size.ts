// The car is bigger or smaller than it was booked. Only work priced by car size moves, by the difference between the two
// sizes, so a price the office wrote by hand stays as written.
import { STAFF_SEGMENTS } from "./car-segments.js";
import { isSizePriced } from "./menu.js";
import type { PriceBreakdown, Service, ServiceJob, VehicleCategory } from "./types/index.js";

type Sized = Pick<Service, "category" | "vehicleCategoryPricing">;
type SizedJob = { priceBreakdown: Pick<PriceBreakdown, "vehicleCategory" | "taxRatePercent">; carSize?: VehicleCategory };

/** The size this visit is priced at now. */
export const carSizeOf = (job: SizedJob): VehicleCategory => job.carSize ?? job.priceBreakdown.vehicleCategory;

/** Every service booked on this car. */
export const bookedServiceIds = (job: Pick<ServiceJob, "serviceId" | "lines">): string[] => [...new Set(job.lines?.length ? job.lines.map((l) => l.serviceId) : [job.serviceId])];

export const pricedBySize = (services: readonly Sized[]): boolean => services.some((s) => isSizePriced(s.category));

const extra = (s: Sized, size: VehicleCategory, key: "additionalPricePaise" | "additionalMinutes") =>
  isSizePriced(s.category) ? s.vehicleCategoryPricing.find((r) => r.vehicleCategory === size)?.[key] ?? 0 : 0;

/** What the other size changes, tax included. Below zero when the car is smaller. */
export function sizeChange(job: SizedJob, services: readonly Sized[], to: VehicleCategory): { paise: number; minutes: number } {
  const from = carSizeOf(job);
  const by = (key: "additionalPricePaise" | "additionalMinutes") => services.reduce((t, s) => t + extra(s, to, key) - extra(s, from, key), 0);
  const net = by("additionalPricePaise");
  return { paise: net + Math.round((net * job.priceBreakdown.taxRatePercent) / 100), minutes: by("additionalMinutes") };
}

/** The sizes staff can pick, each value once: Compact SUV is stored and priced as SUV. */
export const CAR_SIZES = STAFF_SEGMENTS.filter((s) => s.key !== "compact-suv");

/** A lower price from the admin is a line of its own, below zero, not work. */
export const PRICE_CHANGE_ID = "price-change";
