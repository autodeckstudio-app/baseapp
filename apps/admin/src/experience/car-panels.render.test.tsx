import React from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { visitCars, type ServiceJob, type VisitRequestRead } from "@autodeck/core";
import { IntakePanel, JobPanel, VisitPanel, type PanelJob } from "./car-panels";

const h = vi.hoisted(() => ({ noShow: vi.fn(), cancel: vi.fn(), photo: vi.fn(), answer: vi.fn(), manage: vi.fn(), history: vi.fn() }));
vi.mock("next/link", () => ({ default: ({ children, ...props }: { children?: unknown }) => React.createElement("a", props, children as never) }));
vi.mock("./SidePanel", () => ({ SidePanel: ({ title, sub, foot, children }: { title: string; sub?: string; foot?: unknown; children: unknown }) => React.createElement("section", null, title, sub, children as never, foot as never) }));
vi.mock("../lib/visit-intake-service", () => ({ answerVisitIntake: h.answer, manageVisitIntake: h.manage, readVisitIntakeHistory: h.history }));
vi.mock("../lib/office-queues", () => ({ markVisitNoShow: h.noShow, cancelVisitForCustomer: h.cancel, getVisitPhotoUrl: h.photo }));

const visit = { id: "v1", version: 1, day: "2026-12-24", window: "morning", status: "expected", vehicleLabel: "Kia Seltos GJ01CD5678", customerName: "Asha Rao", customerPhone: "+919800000101", problem: "Brakes squeak", photo: "x", lines: [{ serviceId: "s", name: "Brakes", inspection: true }] } as unknown as VisitRequestRead;
const text = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
const press = async (r: ReactTestRenderer, words: string) => { const b = r.root.findAll((n) => n.type === "button" && n.findAll((x) => x.children.includes(words)).length > 0)[0]; await act(async () => { b!.props.onClick(); }); };
const show = async (el: React.ReactElement) => { let r!: ReactTestRenderer; await act(async () => { r = create(el); }); return r; };
beforeEach(() => vi.clearAllMocks());

it("an app visit shows who, what and when, and can be marked as not come", async () => {
  const changed = vi.fn(); h.noShow.mockResolvedValue({ ...visit, status: "no_show" });
  const r = await show(<VisitPanel car={{ make: "Kia", model: "Seltos", registrationNumber: "GJ01CD5678", color: "Blue" } as never} visit={visit} open onClose={() => undefined} onChanged={changed} />);
  for (const words of ["Kia Seltos", "GJ 01 CD 5678", "Asha Rao", "Brakes squeak", "Free check-up first", "tel:+919800000101"]) expect(text(r)).toContain(words);
  await press(r, "Mark");
  expect(h.noShow).toHaveBeenCalledWith(visit);
  expect(changed).toHaveBeenCalledWith(expect.objectContaining({ status: "no_show" }));
});
it("cancelling asks once more, and a failed save is said", async () => {
  h.cancel.mockRejectedValue(new Error("x"));
  const r = await show(<VisitPanel car={{ make: "Kia", model: "Seltos", registrationNumber: "GJ01CD5678", color: "Blue" } as never} visit={visit} open onClose={() => undefined} onChanged={() => undefined} />);
  await press(r, "Cancel visit");
  expect(h.cancel).not.toHaveBeenCalled();
  await press(r, "Yes, cancel");
  expect(h.cancel).toHaveBeenCalledTimes(1);
  expect(text(r)).toContain("That was not saved");
});
it("a closed visit can no longer be changed", async () => {
  expect(text(await show(<VisitPanel car={null} visit={{ ...visit, status: "withdrawn" }} open onClose={() => undefined} onChanged={() => undefined} />))).not.toContain("Not coming?");
});

const job = { id: "j1", status: "IN_PROGRESS", customerId: "c1", vehicleId: "v1", paymentStatus: "unpaid", totalAmount: 60000, scheduledAt: "2026-12-24T04:30:00Z", estimatedEndAt: "2026-12-24T06:40:00Z", createdAt: "2026-12-24T04:00:00Z", statusHistory: [], lines: [{ serviceId: "s", name: "Regular Wash" }], vehicleSnapshot: { make: "Tata", model: "Nexon", registrationNumber: "GJ01AB1234", color: "Red" } } as unknown as ServiceJob;
const at = (over: Partial<PanelJob> = {}): PanelJob => ({ job: visitCars([job])[0]!, quote: null, customer: { name: "Dev", phone: "+919800000102" }, bay: "Wash 1", ...over });
const panel = (a: PanelJob) => show(<JobPanel at={a} open now={Date.parse("2026-12-24T06:00:00Z")} onClose={() => undefined} />);
it("a car in work shows its step, time left, bill and the way to everything else", async () => {
  const t = text(await panel(at()));
  for (const words of ["Tata Nexon", "Working on it", "40 min left", "₹600", "Not paid yet", "Should be ready", "/jobs/j1", "/customers/c1"]) expect(t).toContain(words);
});
it("a price still with the customer is not called a bill, and gives no ready time", async () => {
  const t = text(await panel(at({ quote: "quoted" })));
  expect(t).toContain("Price not agreed yet");
  expect(t).not.toContain("Should be ready");
  expect(t).not.toContain("Not paid yet");
});
it("a car in for two services lists both with where each one is, and one bill", async () => {
  const two = visitCars([{ ...job, visitId: "v" }, { ...job, id: "j2", visitId: "v", status: "STANDBY", totalAmount: 40000, estimatedEndAt: "2026-12-24T09:30:00Z", lines: [{ serviceId: "t", name: "Window tint" }] } as unknown as ServiceJob])[0]!;
  const t = text(await panel(at({ job: two })));
  for (const words of ["Regular Wash", "Working on it", "Window tint", "Waiting for bay", "₹1,000", "3:00 pm"]) expect(t).toContain(words);
});

it("a phone yes for several services needs who said it, then is saved for the exact price on screen", async () => {
  const intake = { id: "i1", revision: 2, status: "offered", customerId: "c1", customerName: "Asha Rao", vehicleId: "v", vehicleLabel: "Kia Seltos", studioId: "s", expiresAt: "2099-01-01T00:00:00Z", totalAmount: 650000, visitId: null, lines: [{ id: "l0", serviceId: "w", name: "Wash", workingMinutes: 60, priceKind: "fixed", totalAmount: 150000 }, { id: "l1", serviceId: "b", name: "Brakes", workingMinutes: 60, priceKind: "quote", totalAmount: 500000 }] } as never;
  const answered = vi.fn(); h.answer.mockResolvedValue({ id: "i1", status: "accepted" });
  const r = await show(<IntakePanel intake={intake} car={null} phone="+919800000101" open now={0} onClose={() => undefined} onAnswered={answered} />);
  await press(r, "They said yes");
  expect(h.answer).not.toHaveBeenCalled();
  expect(text(r)).toContain("Write who said it and when.");
  await act(async () => { r.root.findByType("input").props.onChange({ target: { value: "Asha said yes at 4 pm" } }); });
  await press(r, "They said yes");
  expect(h.answer).toHaveBeenCalledWith(intake, "accepted", "phone", "Asha said yes at 4 pm");
  expect(answered).toHaveBeenCalledWith(expect.objectContaining({ status: "accepted" }));
});

it("a price that is missing or ran out cannot be answered, only written again", async () => {
  const base = { id: "i1", revision: 1, customerId: "c1", customerName: "Asha Rao", vehicleId: "v", vehicleLabel: "Kia Seltos", studioId: "s", visitId: null, lines: [{ id: "l0", serviceId: "b", name: "Brakes", workingMinutes: 60, priceKind: "quote", totalAmount: null }] };
  for (const [state, words] of [[{ status: "draft", expiresAt: null, totalAmount: null }, "Send the price"], [{ status: "offered", expiresAt: "2020-01-01T00:00:00Z", totalAmount: 100 }, "Send the price again"]] as const) {
    const r = await show(<IntakePanel intake={{ ...base, ...state } as never} car={null} phone={null} open now={Date.now()} onClose={() => undefined} onAnswered={() => undefined} />);
    expect(text(r)).toContain(words);
    expect(text(r)).not.toContain("They said yes");
  }
});

it("a price nobody needs is closed at the exact version seen, and past prices show every send", async () => {
  const intake = { id: "i1", revision: 3, status: "draft", customerId: "c1", customerName: "Asha Rao", vehicleId: "v", vehicleLabel: "Kia Seltos", studioId: "s", expiresAt: null, totalAmount: null, visitId: null, newQuoteRequestedAt: "2026-12-10T10:00:00Z", lines: [{ id: "l1", serviceId: "b", name: "Brakes", workingMinutes: null, priceKind: "quote", totalAmount: null }] } as never;
  h.history.mockResolvedValue({ customerId: "c1", estimates: [{ id: "old", status: "cancelled", revision: 2, createdAt: "2026-12-03T10:00:00Z", expiresAt: null, totalAmount: 450000, offerCount: 2, lastOfferedAt: null, lastOfferedTotalPaise: 450000, revisions: [{ revision: 1, status: "offered", totalAmount: 490000, at: null }] }] });
  h.manage.mockResolvedValue({ id: "i1", status: "cancelled" });
  const answered = vi.fn();
  const r = await show(<IntakePanel intake={intake} car={null} phone={null} open now={0} onClose={() => undefined} onAnswered={answered} />);
  expect(text(r)).toContain("They asked for a new price");
  await press(r, "Show"); expect(h.history).toHaveBeenCalledWith({ studioId: "s", customerId: "c1" });
  for (const words of ["cancelled", "Sent 2 times", "earlier"]) expect(text(r)).toContain(words);
  await press(r, "Close it");
  expect(h.manage).toHaveBeenCalledWith({ intakeId: "i1", expectedRevision: 3, action: "cancel" });
  expect(answered).toHaveBeenCalledWith(expect.objectContaining({ status: "cancelled" }));
});
