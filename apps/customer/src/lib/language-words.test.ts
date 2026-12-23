import { describe, expect, it } from "vitest";
import { WORDS } from "@autodeck/ui/language/words";
import { setLang, translate } from "@autodeck/ui/language";

describe("app language", () => {
  it("every word has both languages, in their own script", () => {
    for (const [en, [hi, gu]] of Object.entries(WORDS)) {
      expect(hi, en).toMatch(/[\u0900-\u097F]/);
      expect(gu, en).toMatch(/[\u0A80-\u0AFF]/);
      expect(gu, en).not.toMatch(/[\u0900-\u0963]/);
      expect(hi, en).not.toMatch(/[\u0A80-\u0AFF]/);
    }
  });
  it("swaps known words and leaves everything else as written", () => {
    expect(translate("Ready", "hi")).toBe("तैयार");
    expect(translate("Refund rules", "gu")).toBe("Refund rules");
    setLang("gu");
    expect(translate("Bookings")).toBe("બુકિંગ");
    setLang("en");
    expect(translate("Bookings")).toBe("Bookings");
  });
});
