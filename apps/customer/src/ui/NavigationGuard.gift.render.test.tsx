import React from "react";
import { create, act } from "react-test-renderer";
import { it, expect, vi, beforeEach } from "vitest";
// Gift links through sign-in, for existing and new customers. Real lib/gift-link and lib/auth-return on a faked browser tab.
const h = vi.hoisted(() => {
  const storage = new Map<string, string>();
  const w: any = {
    location: { pathname: "/", search: "", hash: "" },
    sessionStorage: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) },
    history: { state: null, replaceState: (_s: unknown, _u: string, url: string) => { const u = new URL(url, "https://app.autodeck.in"); w.location = { pathname: u.pathname, search: u.search, hash: u.hash }; } },
  };
  (globalThis as any).window = w;
  return { w, storage, auth: { status: "unauthenticated" } as any, segments: ["(tabs)", "gifts"] as string[], replace: vi.fn(), setup: vi.fn(), save: vi.fn(), noMobile: new Set<string>() };
});
vi.mock("../hooks/useAuth", () => ({ useAuth: () => h.auth }));
vi.mock("expo-router", () => ({ useRouter: () => ({ replace: h.replace }), useSegments: () => h.segments, useLocalSearchParams: () => ({}) }));
vi.mock("../lib/guest-browse", () => ({ isGuestBrowsing: () => false }));
vi.mock("react-native", () => ({ View: (p: any) => React.createElement("View", p, p.children), TextInput: (p: any) => React.createElement("TextInput", p), ScrollView: (p: any) => React.createElement("ScrollView", null, p.children), KeyboardAvoidingView: (p: any) => React.createElement("KAV", null, p.children), Platform: { OS: "web" } }));
vi.mock("../ui/kit", () => ({ ...Object.fromEntries(["Ambient", "Button", "Field", "Kicker", "Loading", "Pane", "T"].map((k) => [k, ({ children, ...p }: any) => React.createElement(k, p, children)])) }));
vi.mock("../ui/LegalLinks", () => ({ LegalLinks: () => null }));
vi.mock("@autodeck/ui/native", () => ({ useExperienceTheme: () => ({ colors: {}, name: "light" }) }));
vi.mock("../lib/auth-service", () => ({ mobileMissing: (id: string) => h.noMobile.has(id), saveMyMobile: (...a: unknown[]) => h.save(...a), signOut: vi.fn(), setupCustomerProfile: (...a: unknown[]) => h.setup(...a), refreshAuthToken: async () => undefined, rememberMyCustomerDocId: async () => undefined, setupCustomerId: (r: any) => r?.customerId ?? null, auth: {} }));
const fill = (r: any, label: string, v: string) => act(async () => r.root.findAllByType("Field").find((f: any) => f.props.label === label).props.onChangeText(v));
import { NavigationGuard } from "./NavigationGuard";
import Setup from "../app/(auth)/setup";
import { captureGiftLinkFromLocation, peekGiftLinkCode } from "../lib/gift-link";

beforeEach(() => {
  h.storage.clear(); h.replace.mockReset(); h.setup.mockReset();
  h.auth = { status: "unauthenticated" }; h.segments = ["(tabs)", "gifts"];
  h.w.location = { pathname: "/", search: "", hash: "" };
});
// The page loads from the WhatsApp link: the root layout captures the code before anything else reads the address.
function openLink(url: string) { const u = new URL(url); h.w.location = { pathname: u.pathname, search: u.search, hash: u.hash }; captureGiftLinkFromLocation(); }
async function mountGuard() { let r: any; await act(async () => { r = create(<NavigationGuard><span /></NavigationGuard>); }); return r; }

it("signed out: the link goes to login, and the remembered page holds no gift code", async () => {
  openLink("https://app.autodeck.in/gifts?code=GW-JW37-PVEU");
  const r = await mountGuard();
  expect(h.replace).toHaveBeenCalledWith("/(auth)/login");
  expect(h.w.location.search).toBe("");
  expect(JSON.stringify([...h.storage.values()])).not.toContain("code=");
  expect(peekGiftLinkCode()).toBe("GWJW37PVEU");
  await act(async () => r.unmount());
});
it("an existing customer signing in comes back to the gift gifts page", async () => {
  openLink("https://app.autodeck.in/gifts?code=GW-JW37-PVEU");
  const r = await mountGuard();
  h.auth = { status: "ready" }; h.segments = ["(auth)", "login"];
  await act(async () => r.update(<NavigationGuard><span /></NavigationGuard>));
  expect(h.replace).toHaveBeenLastCalledWith("/gifts");
  expect(peekGiftLinkCode()).toBe("GWJW37PVEU");
  await act(async () => r.unmount());
});
it("even if the remembered page was lost, a waiting gift code still leads to the gifts page", async () => {
  openLink("https://app.autodeck.in/gifts?code=GW-JW37-PVEU");
  h.storage.delete("autodeck.authReturn.v1");
  h.auth = { status: "ready" }; h.segments = ["(auth)", "login"];
  const r = await mountGuard();
  expect(h.replace).toHaveBeenCalledWith("/gifts");
  await act(async () => r.unmount());
});
it("already signed in: the link opens the gifts page directly, with no redirect", async () => {
  openLink("https://app.autodeck.in/gifts?code=GW-JW37-PVEU");
  h.auth = { status: "ready" };
  const r = await mountGuard();
  expect(h.replace).not.toHaveBeenCalled();
  expect(peekGiftLinkCode()).toBe("GWJW37PVEU");
  await act(async () => r.unmount());
});
it("signing in without a gift link still lands on Home", async () => {
  h.auth = { status: "ready" }; h.segments = ["(auth)", "login"];
  const r = await mountGuard();
  expect(h.replace).toHaveBeenCalledWith("/(tabs)");
  await act(async () => r.unmount());
});
it("a new customer finishing setup goes to the gift, not Home", async () => {
  openLink("https://app.autodeck.in/gifts?code=GW-JW37-PVEU");
  h.setup.mockResolvedValueOnce({ customer: null, customerId: null }).mockResolvedValue({ customerId: "c1" });
  let r: any; await act(async () => { r = create(<Setup />); });
  await fill(r, "Your name", "Asha");
  await fill(r, "Mobile number", "98000 00001");
  await act(async () => r.root.findAllByType("Button").find((b: any) => b.props.label === "Continue").props.onPress());
  expect(h.replace).toHaveBeenCalledWith("/gifts");
  await act(async () => r.unmount());
});
it("a new customer without a gift link finishes setup on Home", async () => {
  h.setup.mockResolvedValueOnce({ customer: null, customerId: null }).mockResolvedValue({ customerId: "c1" });
  let r: any; await act(async () => { r = create(<Setup />); });
  await fill(r, "Your name", "Asha");
  await fill(r, "Mobile number", "98000 00001");
  await act(async () => r.root.findAllByType("Button").find((b: any) => b.props.label === "Continue").props.onPress());
  expect(h.replace).toHaveBeenCalledWith("/(tabs)");
  await act(async () => r.unmount());
});
const words = (r: any) => r.root.findAllByType("T").map((t: any) => [t.props.children, t.children].flat().filter((x: unknown) => typeof x === "string").join("")).join(" ");
it("someone the team saved at the counter is told their account exists, then goes to the gift", async () => {
  openLink("https://app.autodeck.in/gifts?code=GW-JW37-PVEU");
  h.setup.mockResolvedValue({ customerId: "c1", customer: { name: "Asha Patel" }, welcomeBack: true });
  let r: any; await act(async () => { r = create(<Setup />); });
  expect(h.setup).toHaveBeenCalledTimes(1);
  expect(h.setup).toHaveBeenCalledWith({ onlyKnown: true });
  expect(words(r)).toContain("Welcome back, Asha");
  expect(r.root.findAllByType("Field")).toHaveLength(0);
  expect(h.replace).not.toHaveBeenCalled();
  await act(async () => r.root.findByType("Button").props.onPress());
  expect(h.replace).toHaveBeenCalledWith("/gifts");
  await act(async () => r.unmount());
});
it("a customer we already know goes straight in, and an account under another email is explained", async () => {
  h.setup.mockResolvedValue({ customerId: "c1", customer: { name: "Asha" }, welcomeBack: false });
  let r: any; await act(async () => { r = create(<Setup />); });
  expect(h.replace).toHaveBeenCalledWith("/(tabs)");
  await act(async () => r.unmount());
  h.replace.mockReset(); h.setup.mockRejectedValue(Object.assign(new Error("You already have an account with us under another Google email. Please sign in with that one."), { code: "functions/failed-precondition" }));
  await act(async () => { r = create(<Setup />); });
  expect(words(r)).toContain("another Google email");
  expect(h.replace).not.toHaveBeenCalled();
  await act(async () => r.unmount());
});
it("someone new cannot go on without a mobile", async () => {
  h.setup.mockResolvedValue({ customer: null, customerId: null });
  let r: any; await act(async () => { r = create(<Setup />); });
  await fill(r, "Your name", "Asha"); await fill(r, "Mobile number", "12345");
  await act(async () => r.root.findByType("Button").props.onPress());
  expect(words(r)).toContain("10 digit mobile");
  expect(h.setup).toHaveBeenCalledTimes(1);
  await act(async () => r.unmount());
});
it("a customer without a mobile is asked once, and a failed save never locks them out", async () => {
  h.noMobile.add("c1"); h.save.mockReset().mockRejectedValueOnce(new Error("offline"));
  h.auth = { status: "ready", user: { email: "a@example.com" }, claims: { role: "customer" }, customerDocId: "c1" };
  const press = (r: any, label: string) => act(async () => r.root.findAllByType("Button").find((b: any) => b.props.label === label).props.onPress());
  const r = await mountGuard();
  await fill(r, "Mobile number", "+91 98000 00001");
  expect(JSON.stringify(r.toJSON())).not.toContain("Continue for now");
  await press(r, "Save");
  expect(h.save).toHaveBeenCalledWith("c1", "+919800000001");
  await press(r, "Continue for now");
  expect(r.root.findAllByType("Field")).toHaveLength(0);
  // The team opening the customer app is not asked.
  h.auth = { ...h.auth, claims: { role: "studio" } };
  const team = await mountGuard();
  expect(team.root.findAllByType("Field")).toHaveLength(0);
  h.noMobile.clear();
  await act(async () => { r.unmount(); team.unmount(); });
});
