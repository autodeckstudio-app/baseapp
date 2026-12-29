import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
vi.mock("next/link", () => ({ default: ({ children, ...p }: { children?: unknown }) => <a {...(p as object)}>{children as never}</a> }));
import { InvoicesView, billState, billWord } from "./InvoicesView";

type Row = Parameters<typeof InvoicesView>[0]["invoices"][number];
const bill = (id: string, more: Partial<Row>): Row => ({ id, invoiceNumber: `INV-${id}`, customerId: null, status: "issued", total: 60000, issuedAt: "2026-12-20T06:00:00.000Z", ...more });
const bills = [
  bill("service", { paymentId: "p1" }),
  bill("store", { storeOrderId: "o1" }),
  bill("nopay", { paymentId: null }),
  bill("cancelled", { paymentId: "p2", status: "void" }),
];
const show = (status: Parameters<typeof InvoicesView>[0]["status"]) => renderToStaticMarkup(
  <InvoicesView invoices={bills} names={{}} loading={false} error={null} status={status} onStatus={vi.fn()} search="" onSearch={vi.fn()} onOpen={vi.fn()} />,
);
const shown = (html: string) => bills.map((b) => b.id).filter((id) => html.includes(`INV-${id}`));

describe("Bills list", () => {
  it("says Paid for a bill whose money was taken, though it is stored as issued", () => {
    expect(bills.map(billState)).toEqual(["paid", "paid", "issued", "void"]);
  });
  it("the Paid, Not paid and Cancelled filters follow the state on screen", () => {
    expect(shown(show("paid"))).toEqual(["service", "store"]);
    expect(shown(show("issued"))).toEqual(["nopay"]);
    expect(shown(show("void"))).toEqual(["cancelled"]);
    expect(shown(show(""))).toHaveLength(4);
  });
  it("says what is left on a bill given before the money, and Paid for a shared visit's bill", () => {
    expect(billWord(bill("a", { leftToPayPaise: 60000 }))).toBe("Not paid");
    expect(billWord(bill("b", { leftToPayPaise: 20000 }))).toBe("₹200 left to pay");
    expect(billWord(bill("c", { shared: true }))).toBe("Paid");
  });
});
