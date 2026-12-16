import { describe, expect, it } from "vitest";
import { notificationTopic, wantsPushFor } from "./types/notification.js";

describe("notification topics (Settings switches)", () => {
  it("sorts customer alerts into the four Settings switches", () => {
    expect(notificationTopic("job_started")).toBe("visits");
    expect(notificationTopic("vehicle_delivered")).toBe("visits");
    expect(notificationTopic("booking_reminder")).toBe("reminders");
    expect(notificationTopic("expiry_reminder")).toBe("reminders");
    expect(notificationTopic("invoice_issued")).toBe("quotes");
    expect(notificationTopic("quote_ready")).toBe("quotes");
    expect(notificationTopic("winback")).toBe("offers");
  });

  it("never filters staff alerts", () => {
    expect(notificationTopic("floor_alert_staff")).toBeNull();
    expect(wantsPushFor({ push: false, topics: { visits: false, reminders: false, quotes: false, offers: false } }, "floor_alert_staff")).toBe(true);
  });

  it("treats missing preferences as all on", () => {
    expect(wantsPushFor(undefined, "winback")).toBe(true);
    expect(wantsPushFor({ push: true }, "quote_ready")).toBe(true);
  });

  it("respects the master switch and each topic", () => {
    expect(wantsPushFor({ push: false }, "job_started")).toBe(false);
    expect(wantsPushFor({ push: true, topics: { offers: false } }, "winback")).toBe(false);
    expect(wantsPushFor({ push: true, topics: { offers: false } }, "job_started")).toBe(true);
  });
});
