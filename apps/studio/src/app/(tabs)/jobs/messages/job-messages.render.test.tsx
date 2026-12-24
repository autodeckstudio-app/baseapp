import React, { useEffect } from "react";
import { it, expect, vi, beforeEach } from "vitest";
import { create, act } from "react-test-renderer";
const h = vi.hoisted(() => ({ get: vi.fn(), send: vi.fn(), setOptions: vi.fn() }));
vi.mock("expo-router", () => ({ useFocusEffect: (fn: any) => useEffect(fn, [fn]), useLocalSearchParams: () => ({ jobId: "j1" }), useRouter: () => ({ back: () => {}, canGoBack: () => false, replace: () => {} }), useNavigation: () => ({ setOptions: h.setOptions }) }));
vi.mock("../../../../lib/firebase", () => ({ functions: {} }));
vi.mock("../../../../lib/job-messages", async (orig) => ({ ...(await orig<any>()), getFloorThread: h.get, messageCustomerFromFloor: h.send }));
import JobMessages from "./[jobId]";

const text = (t: any): string => JSON.stringify(t.toJSON());
const find = (t: any, label: string) => t.root.findAll((n: any) => (n.props.accessibilityLabel === label || n.props.label === label) && typeof n.props.onPress === "function")[0];
const thread = { customerFirstName: "Arjun", onApp: true, phone: "+919800000222", messages: [{ id: "m1", from: "customer", text: "When will it be ready?", createdAt: "2026-12-16T05:00:00.000Z" }] };

beforeEach(() => { h.get.mockReset(); h.send.mockReset(); });

it("a quick reply fills the box, and Send posts it", async () => {
  h.get.mockResolvedValue(thread);
  h.send.mockResolvedValue(undefined);
  let t: any;
  await act(async () => { t = create(<JobMessages />); });
  expect(text(t)).toContain("When will it be ready?");
  expect(h.setOptions).toHaveBeenCalledWith({ title: "Message Arjun" });
  await act(async () => { find(t, "Use: Your car is ready. Come any time before 8 pm.").props.onPress(); });
  expect(h.send).not.toHaveBeenCalled();
  await act(async () => { find(t, "Send").props.onPress(); });
  expect(h.send).toHaveBeenCalledWith("j1", "Your car is ready. Come any time before 8 pm.");
});

it("offers a call when the customer is not on the app", async () => {
  h.get.mockResolvedValue({ ...thread, onApp: false, messages: [] });
  let t: any;
  await act(async () => { t = create(<JobMessages />); });
  expect(text(t)).toContain("not on the app yet");
  expect(find(t, "Call Arjun")).toBeTruthy();
  expect(find(t, "Send")).toBeUndefined();
});
