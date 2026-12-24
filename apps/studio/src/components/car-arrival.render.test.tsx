import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ job: {} as Record<string, unknown>, replace: vi.fn(), save: vi.fn(), advance: vi.fn(), upload: vi.fn() }));
vi.mock("expo-router", () => ({ useRouter: () => ({ replace: h.replace, back: () => {}, canGoBack: () => false }), useLocalSearchParams: () => ({ jobId: "j" }) }));
vi.mock("../lib/firebase", () => ({ db: {}, functions: {}, storage: {} }));
vi.mock("firebase/firestore", () => ({
  doc: () => ({}),
  getDoc: async () => ({ exists: () => true, data: () => ({ make: "Tata", model: "Nexon", registrationNumber: "GJ01AB1234", odometer: 41000 }) }),
  onSnapshot: (_: unknown, ok: (s: unknown) => void) => { ok({ exists: () => true, id: "j", data: () => h.job }); return () => undefined; },
}));
vi.mock("../lib/studio-service", () => ({ advanceJobStatus: h.advance }));
vi.mock("../lib/car-arrival", async (real) => ({ ...(await real<Record<string, unknown>>()), saveCarArrival: h.save }));
vi.mock("../lib/job-photo-upload", () => ({ uploadJobPhoto: h.upload }));
vi.mock("./CarPhotoField", () => ({ CarPhotoField: (p: object) => React.createElement("PhotoField", p) }));
import CarArrival from "../app/(tabs)/jobs/arrive/[jobId]";

const text = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
const by = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => n.props.label === label)[0]!;
const open = async () => { let r!: ReactTestRenderer; await act(async () => { r = create(<CarArrival />); }); return r; };
beforeEach(() => {
  h.job = { status: "PENDING_VEHICLE", vehicleId: "v", updatedAt: "1" };
  for (const f of [h.replace, h.save, h.advance, h.upload]) f.mockReset();
  h.save.mockResolvedValue({ updatedAt: "2" }); h.advance.mockResolvedValue(undefined); h.upload.mockResolvedValue("t/jobs/j/a.jpg");
});

it("saves the photo, km and marks, then marks the car as here with the fresh version", async () => {
  const r = await open();
  expect(text(r)).toContain("Tata Nexon");
  await act(async () => { by(r, "Photo of the car").props.onPick(new Blob(["x"])); });
  await act(async () => { by(r, "Km on the meter").props.onChangeText("41230"); });
  await act(async () => { r.root.findAll((n) => n.props.accessibilityRole === "button" && n.findAll((c) => c.children.includes("No marks")).length > 0 && typeof n.props.onPress === "function")[0]!.props.onPress(); });
  await act(async () => { by(r, "Car is here").props.onPress(); });
  expect(h.save).toHaveBeenCalledWith("j", expect.objectContaining({ photo: "t/jobs/j/a.jpg", odometer: 41230, damage: null }));
  expect(h.advance.mock.calls[0]!.at(-1)).toMatchObject({ expectedUpdatedAt: "2" });
  expect(h.replace).toHaveBeenCalledWith("/(tabs)/jobs/j");
});

it("a failed save keeps everything typed and does not upload the photo twice", async () => {
  h.save.mockRejectedValueOnce(new Error("internal"));
  const r = await open();
  await act(async () => { by(r, "Photo of the car").props.onPick(new Blob(["x"])); });
  await act(async () => { by(r, "Km on the meter").props.onChangeText("41230"); });
  await act(async () => { r.root.findAll((n) => n.props.accessibilityRole === "button" && n.findAll((c) => c.children.includes("No marks")).length > 0 && typeof n.props.onPress === "function")[0]!.props.onPress(); });
  await act(async () => { by(r, "Car is here").props.onPress(); });
  expect(text(r)).toContain("Not saved. Check your internet");
  expect(h.advance).not.toHaveBeenCalled();
  expect(by(r, "Km on the meter").props.value).toBe("41230");
  await act(async () => { by(r, "Car is here").props.onPress(); });
  expect(h.upload).toHaveBeenCalledTimes(1);
  expect(h.advance).toHaveBeenCalledTimes(1);
});
