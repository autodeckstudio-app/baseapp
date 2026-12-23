import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { expect, it, vi } from "vitest";
import type { Service } from "@autodeck/core";

const h = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("../lib/private-photo-service", () => ({ readPrivatePhoto: h.read }));
import { AfterVisit } from "./after-visit";
import { CheckInCode, checkInSquare } from "./check-in-code";
import { VisitPhotos } from "./visit-photos";

const text = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
const show = async (el: React.ReactElement) => { let r!: ReactTestRenderer; await act(async () => { r = create(el); }); return r; };

it("shows the before and after photos with what was noted, and says so when one cannot load", async () => {
  h.read.mockImplementation(async (_kind: string, _id: string, path: string) => { if (path === "b") throw new Error("offline"); return `private://${path}`; });
  const r = await show(<VisitPhotos job={{ id: "j", arrival: { photo: "a", odometer: 41230, damage: "Scratch on the left door", at: "", by: "" }, readyPhoto: { path: "b", at: "" } } as never} />);
  expect(h.read).toHaveBeenCalledWith("carPhoto", "j", "a");
  expect(text(r)).toContain("Before and after");
  expect(text(r)).toContain("private://a");
  expect(text(r)).toContain("Photo could not load");
  expect(text(r)).toContain("41,230 km on arrival.");
  expect(text(r)).toContain("Already on the car: Scratch on the left door");
});
it("shows nothing at all when staff noted nothing", async () => {
  expect((await show(<VisitPhotos job={{ id: "j" } as never} />)).toJSON()).toBeNull();
});
it("gives care tips and the next step once the work is done", async () => {
  const service = { id: "s", name: "Ceramic coating", category: "ceramic", active: true, careTips: ["No wash for 7 days"] } as unknown as Service;
  const r = await show(<AfterVisit service={service} doneAt="2026-12-20T10:00:00Z" />);
  expect(text(r)).toContain("No wash for 7 days");
  expect(text(r)).toContain("Maintenance coat around June 2027");
});
it("the check-in square is a picture made on the phone, with the letters to read out", async () => {
  const r = await show(<CheckInCode id="booking-1" />);
  const image = r.root.findAll((n) => typeof n.props.accessibilityLabel === "string" && n.props.accessibilityLabel.startsWith("Check-in code "))[0]!;
  const code = image.props.accessibilityLabel.replace("Check-in code ", "");
  expect(text(r)).toContain(`"${code}"`);
  expect(checkInSquare(code)).toMatch(/^data:image\/gif;base64,/);
});
