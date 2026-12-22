import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { addMissed, todayMissedNote } from "./today-missed";

describe("Admin Today never shows a failed count as 0 without saying so", () => {
  it("says nothing when every count loaded", () => {
    expect(todayMissedNote([])).toBeNull();
  });
  it("names one or several failed counts in plain words", () => {
    expect(todayMissedNote(["Documents"])).toBe("Documents could not load, so its count shows 0. Refresh to check again.");
    expect(todayMissedNote(["Documents", "Low stock", "Bays"])).toBe("Documents, Low stock and Bays could not load, so their counts show 0. Refresh to check again.");
  });
  it("adds each name once", () => {
    expect(addMissed(addMissed([], "Bays"), "Bays")).toEqual(["Bays"]);
  });
  it("no feed on Today swallows its error any more", () => {
    const page = readFileSync(new URL("../app/(admin)/dashboard/page.tsx", import.meta.url), "utf8");
    expect(page).not.toMatch(/\(\) => undefined\)/);
    expect(page).toContain('data-testid="today-missed"');
    expect(page).not.toContain("{loadError}");
  });
});

describe("offline notice on every admin page", () => {
  it("is mounted in both admin frames", () => {
    const layout = readFileSync(new URL("../app/(admin)/layout.tsx", import.meta.url), "utf8");
    expect(layout.match(/<OfflineNotice \/>/g)?.length).toBe(2);
  });
});
