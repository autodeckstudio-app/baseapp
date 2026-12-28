import React from "react";
import { act, create } from "react-test-renderer";
import { beforeEach, expect, it, vi } from "vitest";
import { TextInput } from "react-native";

const h = vi.hoisted(() => ({ call: vi.fn(async (_: unknown) => ({ data: { balanceDuePaise: 0, officeReturnDuePaise: 0 } })), n: 0 }));
vi.mock("expo-crypto", () => ({ randomUUID: () => `fixture-receipt-key-${++h.n}` }));
vi.mock("../lib/firebase", () => ({ functions: {} }));
vi.mock("firebase/functions", () => ({ httpsCallable: () => h.call }));
import { CombinedCashReceipt } from "./CombinedCashReceipt";

let r: any;
const open = async () => { await act(async () => { r = create(<CombinedCashReceipt jobId="fixture-job" balancePaise={91950} />); }); };
const button = () => r.root.find((n: any) => typeof n.type !== "string" && /cash received$/i.test(n.props.label ?? ""));
const type = (v: string) => act(async () => r.root.findByType(TextInput).props.onChangeText(v));
const press = () => act(async () => button().props.onPress());
beforeEach(() => { h.call.mockClear(); h.n = 0; });

it("starts with what is left, says the amount on the button and saves it once for this job", async () => {
  await open();
  expect(button().props.label).toBe("₹919.50 cash received");
  await press();
  expect(h.call).toHaveBeenCalledWith({ jobId: "fixture-job", receiptKey: "fixture-receipt-key-1", receivedPaise: 91950, method: "cash" });
  expect(JSON.stringify(r.toJSON())).toContain("All paid");
});
it("does not save an empty or wrong amount", async () => {
  await open();
  for (const wrong of ["", "0", "12.345", "abc"]) { await type(wrong); expect(button().props.disabled).toBe(true); }
});
it("after an answer that never came, only the same amount goes again, with the same key", async () => {
  h.call.mockRejectedValueOnce(new Error("No internet"));
  await open();
  await press();
  await type("500");
  await press();
  expect(h.call).toHaveBeenCalledTimes(1);
  await type("919.50");
  await press();
  expect(h.call.mock.calls.map(([c]: any) => c.receiptKey)).toEqual(["fixture-receipt-key-1", "fixture-receipt-key-1"]);
});
