import { beforeEach, expect, it, vi } from "vitest";
vi.mock("firebase/functions", () => ({ httpsCallable: vi.fn() }));
vi.mock("./firebase", () => ({ functions: {} }));
import { referralCodeFor } from "@autodeck/core";
import { captureFriendCode, forgetFriendCode, friendCodeFor, friendShareMessage, rememberFriendCode } from "./friend-code";

const code = referralCodeFor("sharer"), DAY = 86_400_000;
beforeEach(() => { forgetFriendCode(); vi.unstubAllGlobals(); });

it("keeps a friend's code for a month, never a person's own", () => {
  rememberFriendCode(code.toLowerCase(), 0);
  expect(friendCodeFor("me", 29 * DAY)).toBe(code);
  expect(friendCodeFor("me", 31 * DAY)).toBeNull();
  expect(friendCodeFor("sharer", DAY)).toBeNull();
  expect(rememberFriendCode("HELLO")).toBeNull();
});

it("takes the code from the link and out of the address bar", () => {
  const saved: Record<string, string> = {}, replaceState = vi.fn();
  vi.stubGlobal("window", { location: { pathname: "/membership", search: `?friend=${code}&returnTo=home`, hash: "" }, history: { replaceState }, localStorage: { getItem: (k: string) => saved[k] ?? null, setItem: (k: string, v: string) => { saved[k] = v; }, removeItem: (k: string) => { delete saved[k]; } } });
  expect(captureFriendCode()).toBe(code);
  expect(replaceState.mock.calls[0]![2]).toBe("/membership?returnTo=home");
  expect(friendCodeFor("me")).toBe(code);
});

it("the message carries the link and promises the friend nothing", () => {
  expect(friendShareMessage(code)).toContain(`/membership?friend=${code}`);
  expect(friendShareMessage(code)).not.toMatch(/free|off|%|₹/i);
});
