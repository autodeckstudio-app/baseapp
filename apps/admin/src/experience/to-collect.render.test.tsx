import React from "react";
import { expect, it, vi } from "vitest";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { toCollect, type ServiceJob } from "@autodeck/core";
import { ToCollectPanel } from "./ToCollectPanel";
import { PayLaterControl } from "../components/PayLaterControl";

const h = vi.hoisted(() => ({ role: "admin", call: vi.fn(async () => ({ data: { duePaise: 80000 } })) }));
vi.mock("next/link", () => ({ default: ({ children, ...props }: { children?: unknown }) => React.createElement("a", props, children as never) }));
vi.mock("../lib/firebase", () => ({ db: {}, functions: {} }));
vi.mock("firebase/firestore", () => ({}));
vi.mock("firebase/functions", () => ({ httpsCallable: () => h.call }));
vi.mock("../lib/auth-context", () => ({ useAdminAuth: () => ({ user: { uid: "u" }, claims: { role: h.role, tenantId: "t" }, loading: false }) }));

const job = (over: Partial<ServiceJob> = {}): ServiceJob =>
  ({ id: "j1", tenantId: "t", customerId: "c", status: "DELIVERED", paymentStatus: "unpaid", totalAmount: 80000, sealedAt: "2026-12-20T10:00:00.000Z", statusHistory: [], vehicleId: "v", ...over }) as unknown as ServiceJob;
const text = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
const button = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => n.type === "button" && n.children.join("") === label)[0];
async function show(el: React.ReactElement) { let r!: ReactTestRenderer; await act(async () => { r = create(el); }); return r; }

it("lists who owes what, for how long, with a call and a WhatsApp reminder", async () => {
  const r = await show(<ToCollectPanel list={toCollect([job()])} failed={false} people={{ c: { name: "Ravi Shah", phone: "+919812345678" } }} cars={{ v: "Honda City" }} nowMs={Date.parse("2026-12-23T10:00:00.000Z")} />);
  for (const words of ["₹800 to collect", "Ravi Shah", "Honda City", "Waiting 3 days"]) expect(text(r)).toContain(words);
  const links = r.root.findAllByType("a").map((a) => decodeURIComponent(String(a.props.href)));
  expect(links).toContain("tel:+919812345678");
  expect(links.find((l) => l.startsWith("https://wa.me/919812345678"))).toContain("Hi Ravi, ₹800 is still to be paid for your Honda City");
  expect(links).toContain("/jobs/j1");
});
it("shows nothing when all is paid, and never says so when the list could not load", async () => {
  expect((await show(<ToCollectPanel list={toCollect([])} failed={false} people={{}} cars={{}} nowMs={0} />)).toJSON()).toBeNull();
  expect(text(await show(<ToCollectPanel list={null} failed people={{}} cars={{}} nowMs={0} />))).toContain("Can't load money to collect");
});
it("the admin lets a car go home first, with a note", async () => {
  const r = await show(<PayLaterControl job={job({ status: "READY_FOR_DELIVERY" })} />);
  await act(async () => { button(r, "Customer pays later")?.props.onClick(); });
  await act(async () => { r.root.findByType("input").props.onChange({ target: { value: "Friday" } }); });
  await act(async () => { r.root.findByType("form").props.onSubmit({ preventDefault: () => undefined }); });
  expect(h.call).toHaveBeenCalledWith({ jobId: "j1", allow: true, note: "Friday" });
});
it("the yes can be taken back before the car leaves", async () => {
  const r = await show(<PayLaterControl job={job({ status: "READY_FOR_DELIVERY", payLater: { at: "x", by: "u", note: null } })} />);
  await act(async () => { button(r, "Ask for payment first")?.props.onClick(); });
  expect(h.call).toHaveBeenLastCalledWith({ jobId: "j1", allow: false });
});
it("only the admin sees it, and only while there is money to pay and the car is here", async () => {
  expect((await show(<PayLaterControl job={job()} />)).toJSON()).toBeNull();
  expect((await show(<PayLaterControl job={job({ status: "READY_FOR_DELIVERY", paymentStatus: "paid" })} />)).toJSON()).toBeNull();
  h.role = "studio";
  expect((await show(<PayLaterControl job={job({ status: "READY_FOR_DELIVERY" })} />)).toJSON()).toBeNull();
  h.role = "admin";
});
