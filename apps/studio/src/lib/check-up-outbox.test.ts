import { describe, expect, it, vi } from "vitest";
import type { Inspection } from "@autodeck/core";
import { createCheckUpOutbox, mergeEdit, withEdit, withoutSent, type CheckUpDeps, type SavedCheckUp, type SavedPhoto } from "./check-up-outbox";

const inspection = { id: "j", jobId: "j", status: "in_progress", overallNotes: null, photos: [], checklist: [{ key: "paint", label: "Paint", area: "exterior", rating: null, notes: null }] } as unknown as Inspection;
const offline = () => Object.assign(new Error("internal"), { code: "functions/internal" });

function phone() {
  const disk = { all: {} as Record<string, SavedCheckUp>, photos: new Map<string, SavedPhoto>() };
  let n = 0;
  const deps = {
    read: async () => structuredClone(disk.all),
    write: async (a: Record<string, SavedCheckUp>) => { disk.all = structuredClone(a); },
    photos: { list: async () => [...disk.photos.values()], put: async (p: SavedPhoto) => { disk.photos.set(p.id, p); }, remove: async (id: string) => { disk.photos.delete(id); } },
    send: vi.fn(async () => undefined),
    uploadPhoto: vi.fn(async () => "t/jobs/j/photos/a.jpg"),
    attachPhoto: vi.fn(async () => undefined),
    newId: () => `p${++n}`,
    now: () => 1,
  };
  return { disk, deps: deps as typeof deps & CheckUpDeps };
}
const settle = () => new Promise((r) => setTimeout(r, 5));

describe("check-ups without internet", () => {
  it("keeps every change on the phone and sends them together when it can", async () => {
    const { disk, deps } = phone();
    deps.send.mockRejectedValue(offline());
    const box = createCheckUpOutbox(deps);
    await box.save("j", { items: { paint: { rating: "good" } } });
    await box.save("j", { items: { paint: { notes: "small dent" } } });
    await box.save("j", { overallNotes: "Clean car" });
    await settle();
    expect(box.view("j")).toMatchObject({ waiting: true, sending: false });
    // The app is closed and opened again before the signal is back.
    deps.send.mockReset();
    deps.send.mockResolvedValue(undefined);
    const reopened = createCheckUpOutbox(deps);
    await reopened.flushAll();
    expect(deps.send).toHaveBeenCalledTimes(1);
    expect(deps.send).toHaveBeenCalledWith("j", { items: { paint: { rating: "good", notes: "small dent" } }, overallNotes: "Clean car" });
    expect(reopened.view("j").waiting).toBe(false);
    expect(disk.all["j"]!.edit).toEqual({});
  });

  it("a change made while sending is sent after, never lost", async () => {
    const { deps } = phone();
    let release!: () => void;
    deps.send.mockImplementationOnce(() => new Promise<undefined>((r) => { release = () => r(undefined); }));
    const box = createCheckUpOutbox(deps);
    await box.save("j", { items: { paint: { rating: "good" } } });
    await settle();
    await box.save("j", { items: { paint: { rating: "poor" } } });
    release();
    await settle();
    expect(deps.send).toHaveBeenLastCalledWith("j", { items: { paint: { rating: "poor" } } });
    expect(box.view("j").waiting).toBe(false);
  });

  it("uploads a photo once even when attaching it fails the first time", async () => {
    const { disk, deps } = phone();
    deps.attachPhoto.mockRejectedValueOnce(offline());
    const box = createCheckUpOutbox(deps);
    await box.addPhoto("j", {} as Blob);
    await settle();
    expect(box.view("j").waiting).toBe(true);
    await box.flushAll();
    expect(deps.uploadPhoto).toHaveBeenCalledTimes(1);
    expect(deps.attachPhoto).toHaveBeenCalledTimes(2);
    expect(disk.photos.size).toBe(0);
  });

  it("stops and says so when the check-up was already finished, until staff clear it", async () => {
    const { deps } = phone();
    deps.send.mockRejectedValue(Object.assign(new Error("Already finalized."), { code: "functions/failed-precondition" }));
    const box = createCheckUpOutbox(deps);
    await box.save("j", { overallNotes: "late note" });
    await settle();
    expect(box.view("j").saved?.refused).toBe("Already finalized.");
    await box.flushAll();
    expect(deps.send).toHaveBeenCalledTimes(1);
    await box.discard("j");
    expect(box.view("j").waiting).toBe(false);
  });

  it("opens from the phone, and forgets a finished check-up with nothing to send", async () => {
    const { deps } = phone();
    const box = createCheckUpOutbox(deps);
    await box.remember(inspection, "Tata Nexon");
    const again = createCheckUpOutbox(deps);
    await again.ready;
    expect(again.view("j").saved).toMatchObject({ label: "Tata Nexon", seen: { jobId: "j" } });
    await again.remember({ ...inspection, status: "finalized" }, "Tata Nexon");
    expect(again.list()).toEqual([]);
  });

  it("merges, shows and clears edits by field", () => {
    const a = mergeEdit({ items: { paint: { rating: "good" } } }, { items: { paint: { notes: "x" } } });
    expect(withEdit(inspection, a).checklist[0]).toMatchObject({ rating: "good", notes: "x", label: "Paint" });
    expect(withoutSent(a, { items: { paint: { rating: "good" } } })).toEqual({ items: { paint: { notes: "x" } } });
    expect(withoutSent({ overallNotes: null }, { overallNotes: null })).toEqual({});
  });
});
