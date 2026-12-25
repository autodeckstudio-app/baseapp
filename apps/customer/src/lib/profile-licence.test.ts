import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const read = (p: string) => readFileSync(resolve(".", "src", p.replace(/^\.\.\//, "")), "utf8");
describe("profile licence state", () => {
  const p = read("ui/LicenceSection.tsx");
  it("a saved licence shows its photo, and replacing it is a separate action", () => {
    expect(p).toContain("<SavedLicensePhotoView");
    expect(p).toContain('label="Replace licence photo"');
    expect(p).toContain('label="Keep current photo"');
  });
  it("replace mode exits after save and on account switch", () => {
    expect(p).toContain("setLicReplace(false); setLicRefresh");
    expect(p).toContain("setLicBusy(false); setLicReplace(false);");
    expect(p).toContain("[scope]");
  });
  it("the licence has its own page, and Settings holds neither it nor the name", () => {
    expect(read("app/(tabs)/licence.tsx")).toContain("<LicenceSection");
    expect(read("app/(tabs)/profile.tsx")).toContain('go("/(tabs)/licence")');
    for (const f of ["app/(tabs)/settings.tsx", "ui/AccountSection.tsx"]) expect(read(f), f).not.toMatch(/LicenceSection|uploadLicense|NameForm|"Your name"/);
  });
});
