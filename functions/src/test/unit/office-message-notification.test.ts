import { describe, expect, it } from "vitest";
import type { AuditLog } from "@autodeck/core";
import { buildNotification } from "../../lib/notification-events.js";

const log = (text: unknown) => ({ id: "log1", tenantId: "t", action: "customer.message_sent", entityType: "Customer", entityId: "cust1", metadata: { text } }) as unknown as AuditLog;

describe("office message notification", () => {
  it("goes to the customer with the office's words", async () => {
    expect(await buildNotification({} as never, log("Your car is ready."))).toMatchObject({ userId: "cust1", type: "office_message", title: "Message from AutoDeck", body: "Your car is ready.", entityType: "Message" });
  });
  it("sends nothing for an empty message", async () => {
    expect(await buildNotification({} as never, log("  "))).toBeNull();
  });
});
