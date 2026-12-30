vi.mock("../lib/vehicle-service", () => ({ resolveVehiclePhotoUrl: async () => null }));
import React from "react";
import { describe, expect, it, vi } from "vitest";
// @ts-expect-error workspace lacks react-dom server types
import { renderToStaticMarkup } from "react-dom/server";
import { writeFileSync } from "node:fs";
import { StyleSheet } from "react-native";

vi.mock("expo-router", () => ({ useRouter: () => ({ back() {}, replace() {}, navigate() {}, canGoBack: () => true }), useSegments: () => ["(tabs)", "bookings", "[id]"], usePathname: () => "/bookings/b1", useNavigation: () => ({ setOptions() {}, addListener: () => () => {} }), useFocusEffect: () => {}, useLocalSearchParams: () => ({}) }));
vi.mock("@autodeck/ui/native", async () => { const t = await import("@autodeck/ui/theme"); return { useExperienceTheme: () => ({ name: "light", colors: t.lightColors }), useReduceTransparency: () => false, LiquidGlass: ({ children }: { children: React.ReactNode }) => children, Icon: () => null }; });

import { QuickTrack, quickTrackView } from "./QuickTrack";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const booking: any = { id: "b1", status: "ACTIVE", quoteStatus: null, vehicleSnapshot: { make: "Hyundai", model: "Creta", registrationNumber: "GJ01AB1234" } };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const job: any = { id: "j1", bookingId: "b1", status: "IN_PROGRESS", visitId: null };

describe("Track loads fast", () => {
  it("shows the stage from the copy on the phone, with no buttons to pay or cancel", () => {
    const html = renderToStaticMarkup(<QuickTrack booking={booking} job={job} onBack={() => {}} />);
    expect(html).toContain("quick-track");
    expect(html).toContain(quickTrackView(booking, job).headline);
    expect(html).toContain("Getting the latest from the studio");
    expect(html).not.toMatch(/Pay now|Cancel booking|Approve/);
    const css = (StyleSheet as unknown as { getSheet(): { textContent: string } }).getSheet().textContent;
    writeFileSync("/tmp/quick-track.html", `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}html,body{margin:0;min-height:100vh;font-family:Arial}</style>${html}`);
  });

  it("says the stage in the same words as the live page", () => {
    expect(quickTrackView(booking, job)).toEqual({ headline: expect.any(String), line: "Your car is being worked on now.", live: true });
    expect(quickTrackView(booking, { ...job, status: "PENDING_VEHICLE" }).headline).toBe("Waiting for your car");
    expect(quickTrackView({ ...booking, quoteStatus: "quoted" }, { ...job, status: "VEHICLE_RECEIVED" }).line).toBe("A quote is waiting for your approval");
  });

  it("does not guess when it cannot know", () => {
    expect(quickTrackView(booking, null).live).toBe(false);
    expect(quickTrackView(booking, { ...job, visitId: "v1" }).live).toBe(false);
    expect(quickTrackView({ ...booking, status: "COMPLETED" }, job).live).toBe(false);
    expect(quickTrackView(booking, { ...job, status: "CANCELLED" }).live).toBe(false);
  });
});
