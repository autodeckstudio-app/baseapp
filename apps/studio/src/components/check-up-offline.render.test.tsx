import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { beforeEach, expect, it, vi } from "vitest";
import type { CheckUpDeps, CheckUpOutbox } from "../lib/check-up-outbox";

const h = vi.hoisted(() => ({ box: null as unknown, online: false, onData: null as null | ((i: unknown) => void), send: vi.fn() }));
vi.mock("expo-router", () => ({ useSegments: () => [], useRouter: () => ({ push: vi.fn(), back: vi.fn(), canGoBack: () => true }), useLocalSearchParams: () => ({ jobId: "j", car: "Tata Nexon" }) }));
vi.mock("@autodeck/ui/native", () => ({ glassPane: () => ({}), useOnline: () => h.online, Icon: () => null, Logo: () => null }));
vi.mock("../hooks/useCheckUps", async () => {
  const { useEffect, useReducer } = await import("react");
  return { useCheckUps: () => { const [, go] = useReducer((n: number) => n + 1, 0); useEffect(() => (h.box as CheckUpOutbox).subscribe(go), []); return h.box; } };
});
vi.mock("../lib/inspection-service", () => ({ listenToInspection: (_: string, ok: (i: unknown) => void) => { h.onData = ok; return () => undefined; }, finalizeInspection: vi.fn(), inspectionLoadMessage: (e: Error) => e.message }));
vi.mock("./InspectionPhotos", () => ({ InspectionPhotos: () => null }));
import { createCheckUpOutbox } from "../lib/check-up-outbox";
import Inspection from "../app/(tabs)/jobs/inspection/[jobId]";

const inspection = { id: "j", jobId: "j", status: "in_progress", serviceName: "Ceramic", overallNotes: null, photos: [], checklist: [{ key: "paint", label: "Paint condition", area: "exterior", rating: null, notes: null }] };
let disk: Record<string, never> = {};
const phone = (): CheckUpDeps => ({ read: async () => structuredClone(disk), write: async (a) => { disk = structuredClone(a) as never; }, photos: { list: async () => [], put: async () => undefined, remove: async () => undefined }, send: h.send, uploadPhoto: vi.fn(), attachPhoto: vi.fn(), newId: () => "p", now: () => 1 });
const text = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());
const press = (r: ReactTestRenderer, label: string) => r.root.findAll((n) => typeof n.props.onPress === "function" && n.props.accessibilityLabel === label)[0]!;
const settle = () => new Promise((r) => setTimeout(r, 5));

beforeEach(() => { disk = {}; h.online = false; h.send.mockReset(); h.box = createCheckUpOutbox(phone()); });

it("a check-up opened without internet shows the last version, keeps the change and sends it later", async () => {
  await (h.box as CheckUpOutbox).remember(inspection as never, "Tata Nexon");
  h.send.mockRejectedValue(Object.assign(new Error("internal"), { code: "functions/internal" }));
  let r!: ReactTestRenderer;
  await act(async () => { r = create(<Inspection />); });
  expect(text(r)).toContain("Paint condition");
  expect(text(r)).toContain("No internet. Carry on");
  await act(async () => { press(r, "OK").props.onPress(); await settle(); });
  expect(text(r)).toContain("Saved on this phone");
  expect(press(r, "OK").props.accessibilityState.selected).toBe(true);
  expect(text(r)).toContain("You can finish once everything has been sent");
  h.send.mockReset();
  h.send.mockResolvedValue(undefined);
  h.online = true;
  await act(async () => { await (h.box as CheckUpOutbox).flushAll(); });
  expect(h.send).toHaveBeenCalledWith("j", { items: { paint: { rating: "fair" } } });
  await act(async () => { h.onData!({ ...inspection, checklist: [{ ...inspection.checklist[0], rating: "fair" }] }); });
  expect(text(r)).not.toContain("Saved on this phone");
  expect(press(r, "OK").props.accessibilityState.selected).toBe(true);
  await act(async () => r.unmount());
});
