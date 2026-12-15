import { describe, expect, it, vi } from "vitest";
vi.mock("./firebase", () => ({ functions: {} }));
import { conversations, type InboxMessage } from "./messages-service";

const m = (p: Partial<InboxMessage>): InboxMessage => ({ id: "1", from: "customer", text: "hi", createdAt: "2026-12-15T10:00:00Z", officeReadAt: null, customerId: "c1", customerName: "Asha", ...p });

describe("office message inbox", () => {
  it("groups by customer, newest first, counting unread", () => {
    const out = conversations([m({}), m({ id: "2", createdAt: "2026-12-15T11:00:00Z", officeReadAt: "x" }), m({ id: "3", customerId: "c2", customerName: "Ravi", createdAt: "2026-12-15T09:00:00Z" })]);
    expect(out.map((c) => [c.customerName, c.unread, c.last.id])).toEqual([["Asha", 1, "2"], ["Ravi", 1, "3"]]);
  });
});
