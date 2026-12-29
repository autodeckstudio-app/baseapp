import { beforeEach, expect, it, vi } from "vitest";
import { act, create } from "react-test-renderer";
import { createElement as h } from "react";
const api = vi.hoisted(() => ({ create: vi.fn(), answer: vi.fn(), cancel: vi.fn() }));
vi.mock("../lib/approval-service", () => ({ createApproval: api.create, answerForCustomer: api.answer, cancelApproval: api.cancel }));
vi.mock("../lib/job-photo-upload", () => ({ uploadJobPhoto: vi.fn() }));
vi.mock("../lib/firebase", () => ({ db: {}, functions: {}, storage: {} }));
vi.mock("./CarPhotoField", () => ({ CarPhotoField: () => null }));
const catalogue = vi.hoisted(() => ({ services: [{ id: "film", name: "Clear film", category: "ppf", vehicleCategoryPricing: [{ vehicleCategory: "suv", additionalPricePaise: 1_000_000, additionalMinutes: 60 }] }], loading: false, error: null, revision: 0, isCurrent: () => true, refresh: () => {} }));
vi.mock("../hooks/usePublishedServices", () => ({ usePublishedServices: () => catalogue }));
import { AskCustomer } from "./AskCustomer";
import { CarSizeSheet } from "./CarSizeSheet";

/* eslint-disable @typescript-eslint/no-explicit-any */
const job: any = { id: "j", serviceId: "film", priceBreakdown: { vehicleCategory: "sedan", taxRatePercent: 0 }, totalAmount: 4_000_000 };
const walkIn: any = { authUid: null, appSince: null }, appUser: any = { authUid: "u", appSince: "2026-01-01" };
const show = async (el: any) => { let t: any; await act(async () => { t = create(el); }); return t; };
const words = (n: any): string => (typeof n === "string" ? n : Array.isArray(n) ? n.map(words).join("") : n?.children ? words(n.children) : "");
const press = (t: any, label: string) => act(async () => { t.root.findAll((n: any) => typeof n.props.onPress === "function" && !n.props.disabled && (n.props.label === label || n.props.title === label))[0].props.onPress(); });
const chip = (t: any, label: string) => act(async () => { t.root.findAll((n: any) => n.props.accessibilityRole === "button" && typeof n.props.onPress === "function" && n.findAll((c: any) => c.props.children === label).length > 0).at(-1).props.onPress(); });
const type = (t: any, label: string, v: string) => act(async () => { t.root.findAll((n: any) => (n.props.label === label || n.props.accessibilityLabel === label) && n.props.onChangeText)[0].props.onChangeText(v); });
const base = { job, approvals: [] as any[], owner: "o", tenantId: "t" };
beforeEach(() => { api.create.mockReset().mockResolvedValue({ approvalId: "a", asked: true }); api.answer.mockReset().mockResolvedValue(undefined); });

it("work that is not on the price list is typed, by people who write prices only", async () => {
  let t = await show(h(AskCustomer, { ...base, person: appUser, prices: false, typedFirst: false, blocked: false }));
  await press(t, "Ask the customer");
  expect(words(t.toJSON())).not.toContain("Type the work");
  t = await show(h(AskCustomer, { ...base, person: appUser, prices: true, typedFirst: false, blocked: false }));
  await press(t, "Ask the customer"); await chip(t, "Type the work");
  await type(t, "Line 1 description", "Paint correction"); await type(t, "Line 1 amount in rupees", "3000"); await type(t, "Why", "Deep marks");
  await press(t, "Send for a yes");
  expect(api.create).toHaveBeenCalledWith({ jobId: "j", reason: "Deep marks", lines: [{ kind: "labour", label: "Paint correction", amountPaise: 300_000 }] });
  await act(async () => { t.update(h(AskCustomer, { ...base, approvals: [{ id: "a", status: "pending", kind: "work", lines: [], createdAt: "2026-12-29T05:00:00.000Z" }] as any[], person: appUser, prices: true, typedFirst: false, blocked: false })); });
  expect(words(t.toJSON())).toContain("only after they say yes");
});

it("a customer without the app answers here; an app customer answers in the app", async () => {
  const asked: any = { id: "a1", serviceName: "Paint correction", quantity: 1, reason: "Deep marks", priceImpact: 300_000, newTotal: 4_300_000, status: "pending" };
  const props = { ...base, approvals: [asked], prices: true, typedFirst: false, blocked: false };
  expect(words((await show(h(AskCustomer, { ...props, person: appUser }))).toJSON())).not.toContain("They said yes");
  await press(await show(h(AskCustomer, { ...props, person: walkIn })), "They said yes");
  expect(api.answer).toHaveBeenCalledWith("a1", "approved");
});

it("a bigger car is asked with its price, a smaller one is saved", async () => {
  const t = await show(h(CarSizeSheet, { ...base, person: appUser }));
  expect(words(t.toJSON())).toContain("₹10,000 more");
  await press(t, "SUV"); await press(t, "Ask the customer");
  expect(api.create).toHaveBeenCalledWith({ jobId: "j", carSize: "suv" });
  api.create.mockResolvedValue({ approvalId: "a", asked: false, lessPaise: 1_000_000 });
  const big = await show(h(CarSizeSheet, { ...base, job: { ...job, carSize: "suv" }, person: appUser }));
  await press(big, "Sedan"); await press(big, "Save size");
  expect(words(big.toJSON())).toContain("The price is ₹10,000 less now");
});
