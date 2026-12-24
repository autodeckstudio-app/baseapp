/** The PIN sign-in: four taps for a remembered person, a mobile number first for anyone else. */
import React from "react";
import { act, create } from "react-test-renderer";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ call: vi.fn(), signIn: vi.fn(), replace: vi.fn(), last: null as null | { phone: string; name: string }, remember: vi.fn(), forget: vi.fn() }));
vi.mock("react-native", () => ({ Platform: { OS: "web" }, View: "view" }));
vi.mock("expo-router", () => ({ useRouter: () => ({ replace: h.replace }) }));
vi.mock("firebase/auth", () => ({ signInWithCustomToken: (...a: unknown[]) => h.signIn(...a) }));
vi.mock("firebase/functions", () => ({ httpsCallable: () => (p: unknown) => h.call(p) }));
vi.mock("../../lib/firebase", () => ({ auth: {}, functions: {} }));
vi.mock("@autodeck/ui", () => ({ TextInput: () => null }));
vi.mock("@autodeck/ui/native", () => ({ AuthButton: () => null, AuthCard: () => null }));
vi.mock("@autodeck/ui/web", () => ({ PlateScene: (p: any) => React.createElement("plate", p), KeyPad: (p: any) => React.createElement("keypad", p), reducedMotion: () => true }));
vi.mock("../../lib/last-person", () => ({ lastPerson: () => h.last, rememberPhone: (p: string) => h.remember(p), forgetPerson: () => h.forget() }));
import Login from "./login";

let r: any;
const text = () => JSON.stringify(r.toJSON());
const type = async (s: string) => { for (const d of s) await act(async () => { r.root.findByType("keypad").props.onDigit(d); await Promise.resolve(); }); };
const open = async () => { await act(async () => { r = create(<Login />); }); };
beforeEach(() => { vi.useFakeTimers(); h.last = null; for (const f of [h.call, h.signIn, h.replace, h.remember, h.forget]) f.mockReset(); h.call.mockResolvedValue({ data: { token: "t" } }); h.signIn.mockResolvedValue(undefined); });
afterEach(async () => { await act(async () => r.unmount()); vi.useRealTimers(); });

it("a remembered person signs in with four taps", async () => {
  h.last = { phone: "9800000101", name: "Jay" };
  await open();
  expect(text()).toContain("Hello, Jay");
  await type("123"); expect(h.call).not.toHaveBeenCalled(); expect(r.root.findByType("plate").props.filled).toBe(3);
  await type("4");
  expect(h.call).toHaveBeenCalledWith({ phone: "9800000101", pin: "1234" });
  expect(r.root.findByType("plate").props.lit).toBe(true);
  expect(h.signIn).toHaveBeenCalledWith({}, "t"); expect(h.replace).toHaveBeenCalledWith("/(tabs)"); expect(h.remember).toHaveBeenCalledWith("9800000101");
});
it("a new person types the mobile number first, and it moves on by itself", async () => {
  await open();
  expect(text()).toContain("Your mobile number"); expect(r.root.findByType("keypad").props.onForgot).toBeUndefined();
  await type("9800000102"); expect(text()).toContain("PIN for ");
  await type("4321"); expect(h.call).toHaveBeenCalledWith({ phone: "9800000102", pin: "4321" });
});
it("a pasted number with +91 works, and a wrong one says so", async () => {
  await open();
  const field = () => r.root.findByProps({ "data-testid": "studio-mobile" });
  await act(async () => field().props.onChange({ target: { value: "1234567890" } })); expect(text()).toContain("Enter your 10-digit mobile number.");
  await act(async () => field().props.onChange({ target: { value: "+91 98000 00103" } })); expect(text()).toContain("PIN for ");
});
it("a wrong PIN clears the plate, keeps the lights off and shows the server's words", async () => {
  h.last = { phone: "9800000101", name: "Jay" }; h.call.mockRejectedValue({ code: "functions/permission-denied", message: "That PIN is not right." });
  await open(); await type("9999");
  const plate = r.root.findByType("plate").props; expect(plate.filled).toBe(0); expect(plate.lit).toBe(false); expect(plate.wrong).toBe(true);
  expect(text()).toContain("That PIN is not right."); expect(h.signIn).not.toHaveBeenCalled(); expect(h.remember).not.toHaveBeenCalled();
  expect(r.root.findByType("keypad").props.disabled).toBe(false);
});
it("Not me clears the name and asks for a mobile number", async () => {
  h.last = { phone: "9800000101", name: "Jay" }; await open();
  await act(async () => r.root.findByProps({ className: "si-link" }).props.onClick());
  expect(h.forget).toHaveBeenCalled(); expect(text()).toContain("Your mobile number");
});
it("fast extra taps send the PIN once", async () => {
  h.last = { phone: "9800000101", name: "Jay" }; await open();
  await act(async () => { const { onDigit } = r.root.findByType("keypad").props; for (const d of "123456") onDigit(d); });
  expect(h.call).toHaveBeenCalledTimes(1); expect(h.call).toHaveBeenCalledWith({ phone: "9800000101", pin: "1234" });
});
