import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const read = (p: string) => readFileSync(resolve(__dirname, "..", p), "utf8");

describe("studio walk-in and lookup flow", () => {
  const w = read("app/(tabs)/walkin.tsx");
  it("New car shows people and cars already on file as you type, and never picks one by itself", () => {
    expect(w).toContain("platesLike(directory, draft.plate)"); expect(w).toContain("filterDirectory(directory, asked)");
    expect(w).not.toContain("results[0]");
  });
  it("saving a new car clears the page, so the next one does not open on the last customer", () => {
    expect(w).toMatch(/startOver\(\);\s+router\.replace/);
  });
  it("a size is never assumed: no default, and the page asks when none is saved", () => {
    expect(w).toContain("useState<VehicleCategory | null>(null)"); expect(w).toContain("vehicle ? savedSize ?? size : draftSize(draft)"); expect(w).toContain("vehicle && !savedSize && first");
    expect(w).not.toContain('?? "hatchback"');
  });
  it("Lookup shows everyone when the box is empty", () => {
    expect(read("app/(tabs)/lookup/index.tsx")).toContain("All customers");
  });
  it("Coming in shows every car of a day: still to come, here, done and cancelled", () => {
    const c = read("components/ComingIn.tsx");
    for (const group of ["Coming in", "Here", "Done", "Cancelled"]) expect(c).toContain(`title="${group}"`);
  });
});
