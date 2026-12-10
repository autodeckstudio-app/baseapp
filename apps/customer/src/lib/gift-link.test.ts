import { afterEach, describe, expect, it, vi } from "vitest";

// A browser tab: address bar, history and this tab's sessionStorage (which survives a refresh).
function tab(pathname: string, search = "", hash = "", storage = new Map<string, string>()) {
  const w: any = {
    location: { pathname, search, hash },
    sessionStorage: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, String(v)), removeItem: (k: string) => void storage.delete(k) },
    history: {
      state: null,
      replaceState: vi.fn((_s: unknown, _u: string, url: string) => { const u = new URL(url, "https://app.autodeck.in"); w.location = { pathname: u.pathname, search: u.search, hash: u.hash }; }),
    },
  };
  return { w, storage };
}
// Loading the module is what the app does at start (root layout import).
async function open(w: unknown) {
  vi.resetModules(); vi.stubGlobal("window", w);
  return await import("./gift-link");
}
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("gift link capture", () => {
  it("opening a gift link keeps the code and takes it out of the address bar", async () => {
    const { w } = tab("/gifts", "?code=GW-JW37-PVEU");
    const m = await open(w);
    expect(m.peekGiftLinkCode()).toBe("GWJW37PVEU");
    expect(w.location.pathname + w.location.search).toBe("/gifts");
    expect(w.history.replaceState).toHaveBeenCalledTimes(1);
  });
  it("keeps other query values and the hash, and accepts lower case and a trailing slash", async () => {
    const { w } = tab("/gifts/", "?utm=wa&code=gw-jw37-pveu", "#top");
    const m = await open(w);
    expect(m.peekGiftLinkCode()).toBe("GWJW37PVEU");
    expect(`${w.location.pathname}${w.location.search}${w.location.hash}`).toBe("/gifts?utm=wa#top");
  });
  it("refreshing the gifts page keeps the code although the address bar no longer has it", async () => {
    const { w, storage } = tab("/gifts", "?code=GW-JW37-PVEU");
    await open(w);
    const again = tab(w.location.pathname, w.location.search, "", storage);
    const m = await open(again.w);
    expect(again.w.history.replaceState).not.toHaveBeenCalled();
    expect(m.peekGiftLinkCode()).toBe("GWJW37PVEU");
    expect(m.homeOrGiftRedeem("/(tabs)")).toBe("/gifts");
  });
  it("a malformed code is not kept but is still removed from the address bar", async () => {
    const { w } = tab("/gifts", "?code=<script>");
    const m = await open(w);
    expect(m.peekGiftLinkCode()).toBeNull();
    expect(w.location.search).toBe("");
  });
  it("a code on any other page is ignored", async () => {
    const { w } = tab("/catalogue", "?code=GW-JW37-PVEU");
    const m = await open(w);
    expect(m.peekGiftLinkCode()).toBeNull();
    expect(w.history.replaceState).not.toHaveBeenCalled();
    expect(m.homeOrGiftRedeem("/(tabs)")).toBe("/(tabs)");
  });
  it("a kept code expires after two hours and can be cleared", async () => {
    const { w } = tab("/gifts", "?code=GW-JW37-PVEU");
    const m = await open(w);
    expect(m.peekGiftLinkCode(Date.now() + 119 * 60_000)).toBe("GWJW37PVEU");
    expect(m.peekGiftLinkCode(Date.now() + 121 * 60_000)).toBeNull();
    m.clearGiftLinkCode();
    expect(m.peekGiftLinkCode()).toBeNull();
  });
  it("without a browser (native) the code from the route is kept in memory", async () => {
    const m = await open(undefined);
    expect(m.captureGiftLinkFromLocation()).toBeNull();
    expect(m.rememberGiftLinkCode("GW-JW37-PVEU")).toBe("GWJW37PVEU");
    expect(m.peekGiftLinkCode()).toBe("GWJW37PVEU");
    expect(m.rememberGiftLinkCode("nope")).toBeNull();
  });
});
