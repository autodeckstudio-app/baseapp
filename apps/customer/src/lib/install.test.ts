import { describe, expect, it } from "vitest";
import { chromeLink, installWay } from "./install";
const phone = (userAgent: string, more: object = {}) => ({ navigator: { userAgent }, matchMedia: () => ({ matches: false }), ...more });
const offer = { prompt: async () => undefined, userChoice: Promise.resolve({ outcome: "accepted" }) };
describe("putting the app on the home screen", () => {
  it("uses Chrome's offer when it came, and says nothing when it did not", () => {
    expect(installWay(phone("Android Chrome", { adInstall: offer }))).toBe("offer");
    expect(installWay(phone("Android Chrome"))).toBeNull();
  });
  it("shows an iPhone the steps, and inside another app the way out", () => {
    expect(installWay(phone("iPhone Safari"))).toBe("iphone");
    expect(installWay(phone("iPhone Instagram 300"))).toBe("inside-iphone");
    expect(installWay(phone("Android 14; wv) Instagram 300"))).toBe("inside-android");
    expect(chromeLink("app.example")).toBe("intent://app.example/#Intent;scheme=https;package=com.android.chrome;end");
  });
  it("never asks inside the installed app", () => {
    expect(installWay({ ...phone("Android Chrome", { adInstall: offer }), matchMedia: () => ({ matches: true }) })).toBeNull();
    expect(installWay({ navigator: { userAgent: "iPhone", standalone: true } })).toBeNull();
  });
});
