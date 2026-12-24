import { expect, it, vi } from "vitest";
vi.mock("expo-asset", () => ({ Asset: { fromModule: (m: unknown) => ({ uri: String(m) }) } }));
vi.mock("./catalogue-assets", () => ({ catalogueAsset: ({ id }: { id: string }) => id === "own" ? { source: "own-big", thumbnail: "own-small", product: false } : id === "bottle" ? { source: "bottle", thumbnail: "bottle-small", product: true } : undefined }));
vi.mock("./service-type-images", () => ({ serviceTypeImage: (home: string, family: string) => `type:${home}:${family}` }));
import { serviceRowArt } from "./service-row-art";

it("every garage family has a picture, so Garage reads like the other areas", () => {
  for (const f of ["Routine service", "AC care", "Brakes", "Battery & electrical", "Assessment", "Cooling system", "Wheels & tyres", "Inspection", "Repairs"]) expect(serviceRowArt("x", "garage", f), f).toBeTruthy();
});
it("a service's own picture wins, and a product photo is never used as an illustration", () => {
  expect(serviceRowArt("own", "washing", "Exterior wash")).toBe("own-small");
  expect(serviceRowArt("bottle", "detailing", "Glass")).toBe("type:detailing:Glass");
});
it("protection never shows application art in place of the product", () => expect(serviceRowArt("own", "paint", "PPF")).toBeNull());
