import React, { useEffect } from "react";
import { it, expect, vi, beforeEach } from "vitest";
import { create, act } from "react-test-renderer";
const h = vi.hoisted(() => ({ list: vi.fn(), move: vi.fn(), visit: vi.fn(), params: {} as { code?: string } }));
vi.mock("expo-router", () => ({useSegments:()=>[],useLocalSearchParams:()=>h.params,useRouter:()=>({back(){},replace(){},canGoBack:()=>false}), useFocusEffect: (fn: any) => useEffect(fn, [fn]) }));
vi.mock("../../components/Sheet", () => ({ Sheet: (p: { open: boolean; children?: unknown }) => (p.open ? p.children : null) }));
vi.mock("../../lib/firebase", () => ({ functions: {} }));
vi.mock("../../lib/store-counter", async (orig) => ({ ...(await orig<any>()), listCounterOrders: h.list, moveCounterOrder: h.move, chooseFittingVisit: h.visit }));
import StoreOrders from "./store-orders";

const text = (t: any): string => JSON.stringify(t.toJSON());
const ready = { id: "o1", number: "AD-S-1001", lines: [{ productId: "p", variantId: "v", name: "Cabin scent", variantLabel: "Oud", quantity: 2, unitPaise: 49900, linePaise: 99800 }], totalPaise: 99800, fulfilment: "collect", address: null, fittingDay: null, note: null, giftNote: null, fittingJobId: null, customerId: "c1", status: "ready", paid: false, collectionCode: "4821", createdAt: "2026-12-16T05:00:00.000Z", customerName: "Priya Shah", customerPhone: null };
const open = async (t: any) => { const row = t.root.findAll((n: any) => n.props.accessibilityRole === "button" && typeof n.props.onPress === "function" && n.findAll((c: any) => c.children?.includes("Priya Shah")).length > 0)[0]; await act(async () => { row.props.onPress(); }); };
const press = async (t: any, label: string) => { const b = t.root.findAll((n: any) => (n.props.accessibilityLabel === label || n.props.label === label) && typeof n.props.onPress === "function")[0]; await act(async () => { b.props.onPress(); }); };

beforeEach(() => { h.list.mockReset(); h.move.mockReset(); h.visit.mockReset(); h.params = {}; });

it("takes the cash and finishes a ready, unpaid order, after asking once", async () => {
  h.list.mockResolvedValue({ orders: [ready], visits: [] });
  h.move.mockResolvedValue(undefined);
  let t: any;
  await act(async () => { t = create(<StoreOrders />); });
  expect(text(t)).toContain("Priya Shah");
  await open(t);
  const s = text(t);
  expect(s).toContain("code 4821");
  expect(s).toContain("Take ₹998 cash and finish");
  await press(t, "Take ₹998 cash and finish");
  expect(h.move).not.toHaveBeenCalled();
  await press(t, "Yes, I have the cash");
  expect(h.move).toHaveBeenCalledWith({ orderId: "o1", payment: { method: "cash" }, status: "completed" });
});

it("puts a part on the customer's own visit, and takes its cash without marking it fitted", async () => {
  h.list.mockResolvedValue({ orders: [{ ...ready, lines: [{ ...ready.lines[0], fittedAtStudio: true }] }], visits: [{ jobId: "j1", customerId: "c1", label: "Creta, 23 Dec" }, { jobId: "j2", customerId: "c2", label: "Nexon, 23 Dec" }] });
  let t: any;
  await act(async () => { t = create(<StoreOrders />); });
  await open(t);
  expect(text(t)).toContain("Creta, 23 Dec");
  expect(text(t)).not.toContain("Nexon");
  await press(t, "Creta, 23 Dec");
  expect(h.visit).toHaveBeenCalledWith("o1", "j1");
  await press(t, "Take ₹998 cash");
  await press(t, "Yes, I have the cash");
  expect(h.move).toHaveBeenCalledWith({ orderId: "o1", payment: { method: "cash" } });
});

it("asks once more before cancelling", async () => {
  h.list.mockResolvedValue({ orders: [{ ...ready, status: "placed" }], visits: [] });
  h.move.mockResolvedValue(undefined);
  let t: any;
  await act(async () => { t = create(<StoreOrders />); });
  await open(t);
  expect(text(t)).toContain("Mark packed");
  await press(t, "Cancel order");
  expect(h.move).not.toHaveBeenCalled();
  await press(t, "Yes, cancel AD-S-1001");
  expect(h.move).toHaveBeenCalledWith({ orderId: "o1", status: "cancelled" });
});

it("says the Store is not open yet when its server function is not live, instead of an error", async () => {
  h.list.mockRejectedValue(Object.assign(new Error("not-found"), { code: "functions/not-found" }));
  let t: any;
  await act(async () => { t = create(<StoreOrders />); });
  expect(text(t)).toContain("The Store is not open yet");
  expect(text(t)).not.toContain("could not load");
});

it("still shows a real load failure as an error", async () => {
  h.list.mockRejectedValue(Object.assign(new Error("unavailable"), { code: "functions/unavailable" }));
  let t: any;
  await act(async () => { t = create(<StoreOrders />); });
  expect(text(t)).toContain("Store orders could not load");
  expect(text(t)).not.toContain("The Store is not open yet");
});

it("a scanned code opens its order straight away", async () => {
  h.params = { code: "4821" };
  h.list.mockResolvedValue({ orders: [ready, { ...ready, id: "o2", number: "AD-S-1002", collectionCode: "1111" }], visits: [] });
  let t: any;
  await act(async () => { t = create(<StoreOrders />); });
  expect(text(t)).toContain("Their code 4821");
});
