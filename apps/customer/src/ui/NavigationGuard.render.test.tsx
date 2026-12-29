import React from "react";
import { create, act } from "react-test-renderer";
import { it, expect, vi, beforeEach } from "vitest";
const h = vi.hoisted(() => ({
  auth: { status: "unauthenticated" } as any,
  segments: ["(tabs)", "bookings"] as string[],
  router: { replace: vi.fn() },
  capture: vi.fn(),
  consume: vi.fn(),
  guest: false,
}));
vi.mock("../lib/guest-browse", () => ({ isGuestBrowsing: () => h.guest }));
vi.mock("../hooks/useAuth", () => ({ useAuth: () => h.auth }));
vi.mock("expo-router", () => ({
  useRouter: () => h.router,
  useSegments: () => h.segments,
}));
vi.mock("../lib/auth-return", () => ({
  captureAuthReturn: (p: string) => h.capture(p),
  consumeAuthReturn: () => h.consume(),
}));
vi.mock("react-native", () => ({ View: (p: any) => <div data-testid={p.testID}>{p.children}</div> }));
vi.mock("../lib/auth-service", () => ({ mobileMissing: () => false }));
vi.mock("./MobileStep", () => ({ MobileStep: () => null }));
vi.mock("./kit", () => ({ Loading: (p: any) => <span>{p.label}</span> }));
import { NavigationGuard } from "./NavigationGuard";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
beforeEach(() => {
  h.auth = { status: "unauthenticated" };
  h.segments = ["(tabs)", "bookings"];
  h.router.replace.mockReset();
  h.capture.mockReset();
  h.consume.mockReset();
  h.guest = false;
  vi.stubGlobal("window", {
    location: { pathname: "/bookings/own", search: "?from=link" },
  });
});
async function mount() {
  let r: any;
  await act(async () => {
    r = create(
      <NavigationGuard>
        <div />
      </NavigationGuard>,
    );
  });
  return r;
}
it("signed out own deep link captures intent then sends login", async () => {
  const r = await mount();
  expect(h.capture).toHaveBeenCalledWith("/bookings/own?from=link");
  expect(h.router.replace).toHaveBeenCalledWith("/(auth)/login");
  r.unmount();
});
it("ready login consumes exact safe return instead of losing it to home", async () => {
  h.auth = { status: "ready" };
  h.segments = ["(auth)", "login"];
  h.consume.mockReturnValue("/catalogue?cat=ppf");
  const r = await mount();
  expect(h.router.replace).toHaveBeenCalledWith("/catalogue?cat=ppf");
  r.unmount();
});
it("missing claims goes to setup, and setup is left alone", async () => {
  h.auth = { status: "authenticated_no_claims" };
  const r = await mount();
  expect(h.router.replace).toHaveBeenCalledWith("/(auth)/setup");
  h.router.replace.mockClear();
  h.segments = ["(auth)", "setup"];
  await act(async () =>
    r.update(
      <NavigationGuard>
        <div />
      </NavigationGuard>,
    ),
  );
  expect(h.router.replace).not.toHaveBeenCalled();
  r.unmount();
});
it("revoked session leaves a private screen for login; pending auth never navigates early", async () => {
  h.auth = { status: "loading" };
  const r = await mount();
  expect(h.router.replace).not.toHaveBeenCalled();
  h.auth = { status: "unauthenticated" };
  await act(async () =>
    r.update(
      <NavigationGuard>
        <div />
      </NavigationGuard>,
    ),
  );
  expect(h.router.replace).toHaveBeenCalledWith("/(auth)/login");
  r.unmount();
});
it("signed-out visitors who chose Back to browsing see the catalogue and service detail without being sent to login", async () => {
  h.guest = true;
  for (const segs of [["(tabs)", "catalogue"], ["(tabs)", "catalogue", "[id]"], ["(tabs)", "catalogue", "brands"], ["services"]]) {
    h.segments = segs;
    h.router.replace.mockClear();
    const r = await mount();
    expect(h.router.replace, segs.join("/")).not.toHaveBeenCalled();
    r.unmount();
  }
});
it("booking and enquiries still ask a signed-out visitor to sign in, remembering where they were", async () => {
  for (const segs of [["(tabs)", "book", "[serviceId]"], ["(tabs)", "catalogue", "enquiry"]]) {
    h.segments = segs;
    h.router.replace.mockClear();
    h.capture.mockClear();
    const r = await mount();
    expect(h.capture).toHaveBeenCalled();
    expect(h.router.replace).toHaveBeenCalledWith("/(auth)/login");
    r.unmount();
  }
});
it("a signed-out visitor at app.autodeck.in/ or any catalogue link opens on login, not the catalogue", async () => {
  for (const segs of [[], ["index"], ["(tabs)"], ["(tabs)", "index"], ["(tabs)", "catalogue"], ["services"]]) {
    h.segments = segs;
    h.router.replace.mockClear();
    const r = await mount();
    expect(h.router.replace, JSON.stringify(segs)).toHaveBeenCalledWith("/(auth)/login");
    expect(h.router.replace).not.toHaveBeenCalledWith("/(tabs)/catalogue");
    r.unmount();
  }
});

it("a signed-in user still inside (auth) sees only the loading cover, never an auth or tab screen", async () => {
  h.auth = { status: "ready" };
  h.segments = ["(auth)", "login"];
  const r = await mount();
  expect(r.root.findAllByProps({ "data-testid": "auth-handoff-cover" }).length).toBeGreaterThan(0);
  expect(JSON.stringify(r.toJSON())).toContain("Loading your session");
  r.unmount();
});
it("no cover for signed-out visitors, signed-in users in the app, or while loading", async () => {
  for (const [auth, segs] of [
    [{ status: "unauthenticated" }, ["(auth)", "login"]],
    [{ status: "ready" }, ["(tabs)", "bookings"]],
    [{ status: "loading" }, ["(auth)", "login"]],
  ] as const) {
    h.auth = auth;
    h.segments = [...segs];
    const r = await mount();
    expect(r.root.findAllByProps({ "data-testid": "auth-handoff-cover" }).length).toBe(0);
    r.unmount();
  }
});
it("(auth) starts on login and (tabs) starts on Home so no other screen can flash first", () => {
  const read = (f: string) => readFileSync(resolve(__dirname, "..", "app", f), "utf8");
  expect(read("(auth)/_layout.tsx")).toMatch(/unstable_settings\s*=\s*\{\s*initialRouteName:\s*"login"\s*\}/);
  expect(read("(tabs)/_layout.tsx")).toMatch(/unstable_settings\s*=\s*\{\s*initialRouteName:\s*"index"\s*\}/);
});

it("keeps the page a visitor came for while the router is still leaving sign-in", async () => {
  h.auth = { status: "ready" };
  h.segments = ["(auth)", "login"];
  h.consume.mockReturnValueOnce("/catalogue?home=paint").mockReturnValue(null);
  const r = await mount();
  h.segments = ["(auth)"];
  await act(async () => r.update(<NavigationGuard><div /></NavigationGuard>));
  expect(h.router.replace.mock.calls.map((c) => c[0])).toEqual(["/catalogue?home=paint", "/catalogue?home=paint"]);
  // Signed in, inside the app, and later signed out and in again: Home, not the old page.
  h.segments = ["(tabs)", "catalogue"];
  await act(async () => r.update(<NavigationGuard><div /></NavigationGuard>));
  h.segments = ["(auth)", "login"];
  await act(async () => r.update(<NavigationGuard><div /></NavigationGuard>));
  expect(h.router.replace).toHaveBeenLastCalledWith("/(tabs)");
  r.unmount();
});
