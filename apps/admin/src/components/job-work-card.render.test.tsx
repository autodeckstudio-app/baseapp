import { beforeEach, expect, it, vi } from "vitest";
import { act, create } from "react-test-renderer";
import { createElement as h } from "react";
import type { ServiceJob } from "@autodeck/core";

const m = vi.hoisted(() => ({ send: vi.fn(async (..._a: unknown[]) => ({ data: {} })), services: {} as Record<string, unknown> }));
vi.mock("next/link", () => ({ default: ({ children }: { children: unknown }) => children }));
vi.mock("firebase/functions", () => ({ httpsCallable: (_f: unknown, name: string) => (input: unknown) => m.send(name, input) }));
vi.mock("../lib/firebase", () => ({ functions: {}, db: {} }));
vi.mock("../lib/bookings-service", () => ({ getService: async (id: string) => m.services[id] ?? null }));
import { JobWorkCard } from "./JobWorkCard";

const tick = { at: "2026-12-25T07:50:00.000Z", by: "raj", byName: "Raj" };
const job = (o: Partial<ServiceJob> = {}) => ({ id: "j", serviceId: "film", status: "IN_PROGRESS", totalAmount: 1080000, additionalWorkDelta: 80000, paymentStatus: "unpaid", lines: [{ serviceId: "film", name: "NAR M190", price: 900000 }, { serviceId: "brakes", name: "Brake Pads", price: 120000 }], workSteps: { "booked-1:main": tick, "booked-1:pads": tick, "booked-1:fluid": tick, "booked-0:prep": tick }, ...o }) as unknown as ServiceJob;
const extra = { id: "x", serviceId: "wash", serviceName: "Regular Wash", status: "approved", priceImpact: 80000 };
const text = (r: { toJSON: () => unknown }) => JSON.stringify(r.toJSON());
const draw = async (j: ServiceJob, approvals: unknown[] = []) => { let r: any; await act(async () => { r = create(h(JobWorkCard, { job: j, approvals: approvals as never, booking: null })); }); await act(async () => {}); return r; };

beforeEach(() => {
  m.send.mockClear();
  m.services = { film: { name: "NAR M190", category: "ppf", description: "" }, brakes: { name: "Brake Pads, Shoes, Discs & Drums", category: "garage", description: "" }, wash: { name: "Regular Wash", category: "washing", description: "" } };
});

it("shows garage, studio and one bill, with who finished and what is left", async () => {
  const out = text(await draw(job(), [extra]));
  expect(out).toContain("Garage"); expect(out).toContain("Studio"); expect(out).toContain("Bill");
  expect(out).toContain("Raj"); expect(out).toContain('"Done"'); expect(out).toContain("1 of 8");
  expect(out).toContain("Offers and Club");
  expect(out).toContain("10,800");
});

it("the owner can finish a film from the office, and it names the booked film", async () => {
  const r = await draw(job());
  const row = r.root.findAll((n: any) => n.type === "button" && n.props.className === "of-row" && typeof n.props.onClick === "function")[0];
  await act(async () => row.props.onClick());
  expect(text(r)).toContain("Was NAR M190 fitted, full car?");
  await act(async () => r.root.findAll((n: any) => n.type === "button" && n.props.className === "of-btn")[0].props.onClick());
  expect(m.send).toHaveBeenCalledWith("saveJobWork", { jobId: "j", tick: ["bonnet", "bumper", "fenders", "left", "right", "roof", "rear"].map((k) => `booked-0:${k}`), fitted: { lineId: "booked-0", name: "NAR M190", area: "full_body", replaces: null } });
});

it("nothing can be marked before work starts or after the car has gone", async () => {
  for (const status of ["VEHICLE_RECEIVED", "DELIVERED"] as const) {
    const r = await draw(job({ status }));
    expect(r.root.findAll((n: any) => n.type === "button")).toHaveLength(0);
  }
});
