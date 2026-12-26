import { describe, expect, it } from "vitest";
import { CAR_SIZES, bookedServiceIds, carSizeOf, pricedBySize, sizeChange } from "./car-size";
import { sizePricingFor } from "./menu";
import type { Service } from "./types/index";

const film = { category: "ppf", vehicleCategoryPricing: sizePricingFor(4000000) } as Service, wash = { category: "washing", vehicleCategoryPricing: sizePricingFor(60000) } as Service;
const job = { priceBreakdown: { vehicleCategory: "hatchback" as const, taxRatePercent: 0 } };

describe("the car is another size than booked", () => {
  it("moves only the work priced by size, with tax", () => {
    expect(sizeChange(job, [film, wash], "suv")).toEqual({ paise: 1000000, minutes: 0 });
    expect(sizeChange({ priceBreakdown: { ...job.priceBreakdown, taxRatePercent: 18 } }, [film], "suv").paise).toBe(1180000);
    expect(sizeChange(job, [wash], "suv").paise).toBe(0);
  });
  it("counts from the corrected size, not from the first one", () => {
    const now = { ...job, carSize: "suv" as const };
    expect(carSizeOf(now)).toBe("suv");
    expect(sizeChange(now, [film], "van").paise).toBe(0);
    expect(sizeChange(now, [film], "hatchback").paise).toBe(-1000000);
  });
  it("offers each stored size once", () => {
    expect(CAR_SIZES.map((s) => s.label)).toEqual(["Hatchback", "Sedan", "SUV", "MUV / XUV", "Commercial"]);
    expect(pricedBySize([wash])).toBe(false);
    expect(bookedServiceIds({ serviceId: "a", lines: [{ serviceId: "a" }, { serviceId: "b" }] as never })).toEqual(["a", "b"]);
  });
});
