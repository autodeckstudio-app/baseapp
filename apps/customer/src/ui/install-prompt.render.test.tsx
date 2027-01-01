import React from "react";
import { act, create } from "react-test-renderer";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ status: "unauthenticated", closed: null as string | null }));
vi.mock("../hooks/useAuth", () => ({ useAuth: () => ({ status: h.status }) }));
vi.mock("./NavIcon", () => ({ NavIcon: () => null }));
vi.mock("./floor", () => ({ Panel: (p: any) => React.createElement("panel", p), PanelRow: (p: any) => React.createElement("row", p) }));
vi.mock("react-native", () => ({ Platform: { OS: "web" }, Linking: {}, Pressable: (p: any) => React.createElement("pressable", p), Text: (p: any) => React.createElement("text", p), View: (p: any) => React.createElement("view", p) }));
import { InstallPrompt } from "./InstallPrompt";
beforeEach(() => {
  h.closed = null;
  vi.stubGlobal("navigator", { userAgent: "iPhone", maxTouchPoints: 5 });
  vi.stubGlobal("localStorage", { getItem: () => h.closed, setItem: (_: string, v: string) => { h.closed = v; } });
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("addEventListener", () => {}); vi.stubGlobal("removeEventListener", () => {});
});
afterEach(() => vi.unstubAllGlobals());
const render = async (closable = false) => { let r: any; await act(async () => { r = create(<InstallPrompt closable={closable} />); }); return r; };
it("never covers a guest's first look at the catalogue", async () => {
  h.status = "unauthenticated";
  expect((await render()).toJSON()).toBeNull();
});
it("shows an iPhone the three steps, and stays closed on Home once closed there", async () => {
  h.status = "ready";
  const r = await render(true);
  await act(async () => r.root.findByType("row").props.onPress());
  expect(JSON.stringify(r.toJSON())).toContain("Add to Home Screen");
  await act(async () => r.root.findByProps({ accessibilityLabel: "Not now" }).props.onPress());
  expect(r.toJSON()).toBeNull();
  expect((await render(true)).toJSON()).toBeNull();
  // On You it can always be found again.
  expect((await render()).toJSON()).not.toBeNull();
});
