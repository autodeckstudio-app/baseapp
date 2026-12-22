import { beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ sets: [] as Array<[string, string, unknown]>, deletes: [] as Array<[string, string]> }));
vi.mock("firebase-functions/v2/firestore", () => ({ onDocumentWritten: (_: unknown, fn: unknown) => fn }));
vi.mock("firebase-admin/firestore", () => ({
  FieldPath: { documentId: () => "__id__" },
  getFirestore: () => ({
    collection: (c: string) => ({
      doc: (id: string) => ({
        set: async (v: unknown) => { h.sets.push([c, id, v]); },
        delete: async () => { h.deletes.push([c, id]); },
      }),
    }),
  }),
}));

import { onBookingWrittenCustomerCopy, onPaymentWrittenCustomerCopy } from "../../functions/customer-copy/customer-copies.js";

const event = (id: string, after: Record<string, unknown> | undefined) => ({ params: { id }, data: { after: after ? { data: () => after } : { data: () => undefined } } });

beforeEach(() => { h.sets = []; h.deletes = []; });

it("a booking write rebuilds its customer copy without staff fields", async () => {
  await (onBookingWrittenCustomerCopy as never as (e: unknown) => Promise<void>)(event("b1", { id: "b1", customerId: "c1", assignedEmployeeId: "emp-1" }));
  expect(h.sets).toEqual([["customerBookings", "b1", { id: "b1", customerId: "c1" }]]);
});

it("a removed booking removes its customer copy", async () => {
  await (onBookingWrittenCustomerCopy as never as (e: unknown) => Promise<void>)(event("b1", undefined));
  expect(h.deletes).toEqual([["customerBookings", "b1"]]);
});

it("a payment write rebuilds its customer copy without provider ids", async () => {
  await (onPaymentWrittenCustomerCopy as never as (e: unknown) => Promise<void>)(event("p1", { id: "p1", customerId: "c1", razorpayPaymentId: "pay_1", recordedBy: "emp-2" }));
  expect(h.sets).toEqual([["customerPayments", "p1", { id: "p1", customerId: "c1" }]]);
});

it("approval and paper writes rebuild their customer copies without staff fields", async () => {
  const { onApprovalWrittenCustomerCopy, onPaperWrittenCustomerCopy } = await import("../../functions/customer-copy/customer-copies.js");
  await (onApprovalWrittenCustomerCopy as never as (e: unknown) => Promise<void>)(event("a1", { id: "a1", customerId: "c1", requestedBy: "emp-1" }));
  await (onPaperWrittenCustomerCopy as never as (e: unknown) => Promise<void>)(event("p1", { id: "p1", customerId: "c1", reviewedBy: "emp-2", notes: "staff note" }));
  await (onPaperWrittenCustomerCopy as never as (e: unknown) => Promise<void>)(event("p2", undefined));
  expect(h.sets).toEqual([["customerApprovals", "a1", { id: "a1", customerId: "c1" }], ["customerPapers", "p1", { id: "p1", customerId: "c1" }]]);
  expect(h.deletes).toEqual([["customerPapers", "p2"]]);
});
