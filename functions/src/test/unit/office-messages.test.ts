import { describe, expect, it } from "vitest";
import { messageId } from "../../functions/customer/office-messages.js";
import { sendOfficeMessageSchema, listOfficeMessagesSchema } from "../../schemas/office.js";
import { replyToReviewSchema } from "../../schemas/review.js";
import { buildNotification } from "../../lib/notification-events.js";

describe("customer and office messages", () => {
  it("newer messages sort first by id", () => {
    const older = messageId(1_700_000_000_000, "a");
    const newer = messageId(1_700_000_000_500, "a");
    expect(newer < older).toBe(true);
    expect(older).toMatch(/^\d{13}_a$/);
  });
  it("accepts only short plain text", () => {
    expect(sendOfficeMessageSchema.safeParse({ text: "Is my car ready?" }).success).toBe(true);
    expect(sendOfficeMessageSchema.safeParse({ text: " " }).success).toBe(false);
    expect(sendOfficeMessageSchema.safeParse({ text: "x".repeat(501) }).success).toBe(false);
    expect(sendOfficeMessageSchema.safeParse({ text: "hi there", customerId: "other" }).success).toBe(false);
    expect(listOfficeMessagesSchema.safeParse({}).success).toBe(true);
  });
});

describe("review replies", () => {
  it("checks the reply", () => {
    expect(replyToReviewSchema.safeParse({ reviewId: "b1", text: "Thank you!" }).success).toBe(true);
    expect(replyToReviewSchema.safeParse({ reviewId: "../x", text: "Thank you!" }).success).toBe(false);
  });
  it("tells the customer, opening the visit", async () => {
    const log = { id: "L1", action: "review.replied", entityId: "b1", metadata: { text: "Sorry about the wait." }, after: { customerId: "c1", bookingId: "b1", jobId: null } } as never;
    const n = await buildNotification({} as never, log);
    expect(n).toMatchObject({ userId: "c1", title: "AutoDeck replied to your review", body: "Sorry about the wait.", entityType: "Booking", entityId: "b1" });
  });
});
