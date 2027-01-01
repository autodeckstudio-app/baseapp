import React from "react";
import { act, create } from "react-test-renderer";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ status: "unauthenticated" }));
vi.mock("../hooks/useAuth", () => ({ useAuth: () => ({ status: h.status }) }));
vi.mock("./kit", () => ({ Button: (p: any) => React.createElement("kit-button", p) }));
vi.mock("@autodeck/ui/native", () => ({
  Icon: () => null,
  useExperienceTheme: () => ({ colors: { surface: "s", surfaceElevated: "e", borderSubtle: "b", accentHaze: "h", accentStrong: "a", textPrimary: "t", textSecondary: "t2", scrim: "x" } }),
}));
vi.mock("react-native", () => ({ Platform: { OS: "web" }, Pressable: (p: any) => React.createElement("pressable", p), Text: (p: any) => React.createElement("text", p), View: (p: any) => React.createElement("view", p) }));
import { InstallPrompt } from "./InstallPrompt";
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("navigator", { userAgent: "iPhone", maxTouchPoints: 5 });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
const render = async () => { let r: any; await act(async () => { r = create(<InstallPrompt />); }); await act(async () => { vi.advanceTimersByTime(3000); }); return r; };
it("never covers a guest's first look at the catalogue", async () => {
  h.status = "unauthenticated";
  const r = await render();
  expect(r.toJSON()).toBeNull();
  await act(async () => r.unmount());
});
it("offers itself to a signed-in customer, with the app's own buttons", async () => {
  h.status = "ready";
  const r = await render();
  const labels = r.root.findAllByType("kit-button").map((n: any) => n.props.label);
  expect(labels).toEqual(["How to install", "Not now"]);
  await act(async () => { r.root.findAllByType("kit-button")[0].props.onPress(); });
  expect(JSON.stringify(r.toJSON())).toContain("Open as Web App");
  await act(async () => r.unmount());
});
