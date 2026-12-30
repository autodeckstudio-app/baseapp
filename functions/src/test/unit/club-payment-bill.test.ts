import { beforeEach, expect, it, vi } from "vitest";

const settle = vi.hoisted(() => vi.fn(async () => "made"));
vi.mock("firebase-functions/v2/firestore", () => ({ onDocumentWritten: (_: unknown, fn: unknown) => fn }));
vi.mock("firebase-admin/firestore", () => ({ getFirestore: () => "db" }));
vi.mock("../../lib/club-bill.js", () => ({ settleClubBill: settle }));
import { onClubPaymentBill } from "../../functions/membership/onClubPaymentBill.js";

const write = (before: object | undefined, after: object | undefined) =>
  (onClubPaymentBill as never as (e: unknown) => Promise<void>)({ params: { id: "p1" }, data: { before: { data: () => before }, after: { data: () => after } } });
const club = (status: string) => ({ targetType: "membership", status });
beforeEach(() => settle.mockClear());

it("looks at a Club payment when it is completed or given back, and at its first write", async () => {
  await write(club("pending"), club("completed"));
  await write(undefined, club("completed"));
  await write(club("completed"), club("refunded"));
  expect(settle.mock.calls).toEqual([["db", "p1"], ["db", "p1"], ["db", "p1"]]);
});

it("leaves a plan sold earlier, other payments and a removed record alone", async () => {
  await write(club("completed"), { ...club("completed"), updatedAt: "later" });
  await write({ targetType: "job", status: "pending" }, { targetType: "job", status: "completed" });
  await write(club("completed"), undefined);
  expect(settle).not.toHaveBeenCalled();
});
