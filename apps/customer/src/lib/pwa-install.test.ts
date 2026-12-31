import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { installMode, requestInstall, snoozeInstall, subscribeInstall } from "./pwa-install";

const html = readFileSync(new URL("../../public/index.html", import.meta.url), "utf8");
const inline = html.match(/<script id="install-bridge">([\s\S]*?)<\/script>/)?.[1];
let listeners: Record<string, (event?: unknown) => void>;
let page: { addEventListener: (name: string, fn: (event?: unknown) => void) => void; __autodeckInstall?: unknown };
beforeEach(() => {
  listeners = {};
  page = { addEventListener: (name, fn) => { listeners[name] = fn; } };
  expect(inline).toBeTruthy();
  runInNewContext(inline!, { window: page });
  vi.stubGlobal("__autodeckInstall", page.__autodeckInstall);
  vi.stubGlobal("navigator", { userAgent: "Android Chrome" });
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined });
});
afterEach(() => vi.unstubAllGlobals());

it("captures an install offer before any React subscriber exists, then consumes it once", async () => {
  const event = { preventDefault: vi.fn(), prompt: vi.fn(async () => {}), userChoice: Promise.resolve({ outcome: "accepted" }) };
  listeners.beforeinstallprompt!(event);
  expect(event.preventDefault).toHaveBeenCalledTimes(1);
  expect(installMode(true)).toBe("prompt");
  expect(installMode(false)).toBe("prompt");
  const updates = vi.fn(), stop = subscribeInstall(updates);
  const first = requestInstall();
  expect(await requestInstall()).toBe(false);
  expect(await first).toBe(true);
  expect(event.prompt).toHaveBeenCalledTimes(1);
  expect(installMode(true)).toBeNull();
  expect(installMode(false)).toBeNull();
  expect(updates).toHaveBeenCalled();
  stop();
});
it("hides the cards if Android installs using the browser menu", () => {
  listeners.appinstalled!();
  expect(installMode(false)).toBeNull();
});
it("dismisses Home without removing help from You, even if storage cannot be accessed", () => {
  vi.stubGlobal("localStorage", { getItem: () => { throw Error("blocked"); }, setItem: () => { throw Error("blocked"); } });
  vi.stubGlobal("navigator", { userAgent: "iPhone" });
  expect(installMode(true)).toBe("ios");
  snoozeInstall();
  expect(installMode(true)).toBeNull();
  expect(installMode(false)).toBe("ios");
});
it("does not offer installation again in standalone display", () => {
  vi.stubGlobal("navigator", { userAgent: "iPhone", standalone: true });
  expect(installMode(true)).toBeNull();
  expect(installMode(false)).toBeNull();
});
it("guides detected in-app browsers and iPad desktop-mode Safari", () => {
  vi.stubGlobal("navigator", { userAgent: "iPhone Instagram" });
  expect(installMode(true)).toBe("in-app");
  vi.stubGlobal("navigator", { userAgent: "Macintosh", platform: "MacIntel", maxTouchPoints: 5 });
  expect(installMode(true)).toBe("ios");
});
it("keeps manual Android help on You if the browser provides no prompt", () => {
  expect(installMode(true)).toBeNull();
  expect(installMode(false)).toBe("android");
});
it("handles a rejected install prompt without throwing", async () => {
  listeners.beforeinstallprompt!({ preventDefault() {}, prompt: async () => { throw Error("unavailable"); }, userChoice: Promise.resolve({ outcome: "dismissed" }) });
  expect(await requestInstall()).toBe(false);
  expect(installMode(false)).toBe("android");
});
