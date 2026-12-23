import { describe, expect, it } from "vitest";
import { WORDS } from "@autodeck/ui/language/words";
import { LANGS, loadLang, setLang, translate } from "@autodeck/ui/language";

describe("app language", () => {
  it("every word has Hindi, in its own script", () => {
    for (const [en, hi] of Object.entries(WORDS)) {
      expect(hi, en).toMatch(/[\u0900-\u097F]/);
      expect(hi, en).not.toMatch(/[\u0A80-\u0AFF]/);
    }
  });
  it("swaps known words and leaves everything else as written", () => {
    expect(translate("Ready", "hi")).toBe("तैयार");
    expect(translate("Refund rules", "hi")).toBe("Refund rules");
    setLang("hi");
    expect(translate("Bookings")).not.toBe("Bookings");
    setLang("en");
    expect(translate("Bookings")).toBe("Bookings");
  });
  it("only English is offered, so a phone that saved another language goes back to English", async () => {
    expect(LANGS.map((l) => l.code)).toEqual(["en"]);
    for (const saved of ["gu", "hi"]) {
      loadLang({ getItem: async () => saved, setItem: async () => undefined });
      await Promise.resolve();
      expect(translate("Bookings")).toBe("Bookings");
    }
  });
});
