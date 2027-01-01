import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { expect, it, vi } from "vitest";
import type { Service } from "@autodeck/core";

const h = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("../lib/vehicle-service", () => ({ resolveVehiclePhotoUrl: async () => null, sharedCarUrl: async () => null }));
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
it("covers every service of the visit: the wait with its last day, tips and the next step", async () => {
  const service = (x: object) => ({ active: true, description: "", ...x }) as unknown as Service;
  const services = [service({ id: "o", name: "Oil & Filter Service", category: "garage" }), service({ id: "s", name: "Ceramic coating", category: "ceramic" })];
  const at = (iso: string) => <AfterVisit services={services} doneAt="2026-12-20T10:00:00Z" now={Date.parse(iso)} />;
  const r = await show(at("2026-12-21T10:00:00Z"));
  expect(text(r)).toContain("No wash until Sun 27 Dec");
  expect(text(r)).toContain("Maintenance coat around June 2027");
  expect(text(r)).not.toContain("when the first wash is safe");
  expect(text(await show(at("2026-12-27T10:00:00Z")))).not.toContain("No wash until");
});
it("the check-in square is a picture made on the phone, with the letters to read out", async () => {
  const r = await show(<CheckInCode id="booking-1" />);
  const image = r.root.findAll((n) => typeof n.props.accessibilityLabel === "string" && n.props.accessibilityLabel.startsWith("Check-in code "))[0]!;
  const code = image.props.accessibilityLabel.replace("Check-in code ", "");
  expect(text(r)).toContain(`"${code}"`);
  expect(checkInSquare(code)).toMatch(/^data:image\/gif;base64,/);
});
