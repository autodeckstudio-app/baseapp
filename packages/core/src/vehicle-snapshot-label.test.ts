import { describe, it, expect } from "vitest";
import { vehicleSnapshotLabel } from "./types/customer.js";

// Booking, job and invoice snapshots store a field the car record lacked as null.
describe("vehicleSnapshotLabel", () => {
  it("returns an empty string when make and model are both null, never 'null'", () => {
    expect(vehicleSnapshotLabel({ make: null, model: null })).toBe("");
  });
  it("uses whichever of make and model is recorded", () => {
    expect(vehicleSnapshotLabel({ make: "Tata", model: null })).toBe("Tata");
    expect(vehicleSnapshotLabel({ make: null, model: "Nexon" })).toBe("Nexon");
    expect(vehicleSnapshotLabel({ make: "  ", model: "Nexon" })).toBe("Nexon");
  });
  it("handles a missing snapshot", () => {
    expect(vehicleSnapshotLabel(null)).toBe("");
    expect(vehicleSnapshotLabel(undefined)).toBe("");
  });
});
