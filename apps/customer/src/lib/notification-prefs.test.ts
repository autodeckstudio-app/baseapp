import { describe, expect, it, vi } from "vitest";
vi.mock("./firebase", () => ({ db: {} }));
import { normalisePrefs, TOPIC_ROWS } from "./notification-prefs";

describe("notification prefs", () => {
  it("treats a profile with no prefs as all on", () => {
    expect(normalisePrefs(undefined)).toEqual({ push: true, quietMode: false, topics: { visits: true, reminders: true, quotes: true, offers: true } });
  });
  it("keeps switches the customer turned off", () => {
    expect(normalisePrefs({ push: false, quietMode: false, topics: { offers: false } }).topics.offers).toBe(false);
    expect(normalisePrefs({ push: false }).push).toBe(false);
  });
  it("shows one row per switch, with the agreed words", () => {
    expect(TOPIC_ROWS.map((r) => r.title)).toEqual(["Visit updates", "Reminders", "Quotes and bills", "Offers"]);
  });
});
