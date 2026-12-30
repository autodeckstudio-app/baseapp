// "Other": a typed car reaches the office once, and once added every car like it has its size.
import { beforeAll, beforeEach, expect, it } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { setAddedCars } from "@autodeck/core";
import { createVehicle } from "../../functions/vehicle/createVehicle.js";
import { decideCarRequest, getCarList, getCarRequests } from "../../functions/vehicle/car-list.js";
import { getPrivateFileUrl } from "../../functions/files/getPrivateFileUrl.js";
import { carRequestId, forgetAddedCars } from "../../lib/car-list.js";

const db = getFirestore();
beforeAll(() => { if (!process.env["FIRESTORE_EMULATOR_HOST"] || !process.env["GCLOUD_PROJECT"]?.startsWith("demo-")) throw new Error("demo emulator required"); });
beforeEach(() => { forgetAddedCars(); setAddedCars([]); });

let n = 0, plate = 1000;
type Fn = { run: (r: never) => Promise<unknown> };
const call = <T>(fn: unknown, role: string, tenantId: string, data: unknown = {}) => (fn as Fn).run({ data, auth: { uid: `cl-${role}-${n++}`, token: { role, tenantId, studioId: role === "studio" ? "s" : null } }, rawRequest: { headers: {}, ip: `10.2.0.${n % 250}` } } as never) as Promise<T>;
const tenant = () => `cl-t-${Date.now()}-${n++}`;
const add = (t: string, over: object, role = "customer") => call<{ vehicle: { id: string; category: string | null } }>(createVehicle, role, t, { registrationNumber: `GJ01AB${plate++}`, make: "Tesla", model: "Model Y", year: 2024, color: "White", category: "hatchback", ...over }).then((r) => r.vehicle);
type Req = { id: string; kind: string; make: string; model: string; colour?: string; paint?: string; times: number };
const waiting = (t: string) => call<{ requests: Req[] }>(getCarRequests, "admin", t).then((r) => r.requests);

it("a typed car waits once however often it is typed, then every app offers it with its size", async () => {
  const t = tenant();
  const first = await add(t, {}), second = await add(t, { make: "tesla ", model: "model-y" });
  await add(t, { make: "Hyundai", model: "Creta" }); // on the list already
  const [row, ...rest] = await waiting(t);
  expect(rest).toEqual([]); expect(row).toMatchObject({ kind: "car", make: "Tesla", model: "Model Y", times: 2 });
  expect(row).not.toHaveProperty("sizedByCustomer");

  expect(await call(decideCarRequest, "admin", t, { decision: "add_car", id: row!.id, make: "Tesla", model: "Model Y", sizeKey: "suv" })).toEqual({ id: row!.id, sizesFixed: 2 });
  for (const v of [first, second]) expect((await db.doc(`vehicles/${v.id}`).get()).data()!["category"]).toBe("suv");
  expect(await waiting(t)).toEqual([]);
  expect(await call(getCarList, "customer", t)).toEqual({ added: [{ kind: "car", make: "Tesla", model: "Model Y", sizeKey: "suv", typedMake: "Tesla", typedModel: "Model Y" }] });
  // From now on the size is known, whatever the customer picks, and nothing new waits.
  expect((await add(t, { category: "hatchback" })).category).toBe("suv");
  expect(await waiting(t)).toEqual([]);
  await expect(call(decideCarRequest, "admin", t, { decision: "ignore", id: row!.id })).rejects.toThrow("already decided");
});

it("a wrong spelling is tied to the real car, with the real size", async () => {
  const t = tenant(); await add(t, { make: "Marutti", model: "Swfit" });
  const [row] = await waiting(t);
  await call(decideCarRequest, "admin", t, { decision: "add_car", id: row!.id, make: "Maruti", model: "swift", sizeKey: "suv" });
  expect((await add(t, { make: "marutti", model: "swfit", category: "suv" })).category).toBe("hatchback");
});

it("a new colour is added with its picture; the size staff picked is never changed", async () => {
  const t = tenant();
  await db.doc(`customers/${t}-c`).set({ id: `${t}-c`, tenantId: t, name: "SAMPLE" });
  const staff = await add(t, { ownerId: `${t}-c`, make: "Rivian", model: "R1", category: "van", color: "Sunset Glow" }, "studio");
  const rows = await waiting(t), byKind = (k: string, make: string) => rows.find((r) => r.kind === k && r.make === make)!;
  expect(byKind("colour", "Rivian")).toMatchObject({ colour: "Sunset Glow" });
  await expect(call(decideCarRequest, "admin", t, { decision: "add_car", id: byKind("colour", "Rivian").id, make: "A", model: "B", sizeKey: "suv" })).rejects.toThrow("does not fit");
  await call(decideCarRequest, "admin", t, { decision: "add_colour", id: byKind("colour", "Rivian").id, colour: "Sunset Glow", paint: "orange" });
  expect(await call(decideCarRequest, "admin", t, { decision: "add_car", id: byKind("car", "Rivian").id, make: "Rivian", model: "R1", sizeKey: "suv" })).toMatchObject({ sizesFixed: 0 });
  expect((await db.doc(`vehicles/${staff.id}`).get()).data()!["category"]).toBe("van");
});

it("only the office decides, only in its own studio group, and a bad answer changes nothing", async () => {
  const t = tenant(); await add(t, {}); const [row] = await waiting(t);
  for (const role of ["customer", "studio"]) {
    await expect(call(getCarRequests, role, t)).rejects.toThrow();
    await expect(call(decideCarRequest, role, t, { decision: "ignore", id: row!.id })).rejects.toThrow();
  }
  await expect(call(decideCarRequest, "admin", tenant(), { decision: "ignore", id: row!.id })).rejects.toThrow();
  await expect(call(decideCarRequest, "admin", t, { decision: "add_car", id: row!.id, make: "Tesla", model: "Model Y", sizeKey: "spaceship" })).rejects.toThrow();
  expect(await waiting(t)).toHaveLength(1);
  await call(decideCarRequest, "admin", t, { decision: "ignore", id: row!.id }); await add(t, {});
  expect(await waiting(t)).toEqual([]);
});

it("a shared picture opens for customers only after the office said yes, and carries nothing about the owner", async () => {
  const t = tenant(), id = carRequestId(t, "picture", "Hyundai", "Creta", "2022", "white");
  const row = { id, tenantId: t, status: "new", kind: "picture", make: "Hyundai", model: "Creta", year: 2022, paint: "white", sizeKey: null, times: 1, firstSeenAt: "2026-12-30T00:00:00.000Z" };
  await db.doc(`carRequests/${id}`).set(row);
  const open = async (role: string, tenantId = t) => {
    const uid = `cl-open-${n++}`;
    if (role === "customer") await db.doc(`customers/${uid}`).set({ id: uid, authUid: uid, tenantId, deletedAt: null });
    return (getPrivateFileUrl as unknown as Fn).run({ data: { kind: "sharedCar", id }, auth: { uid, token: { role, tenantId, studioId: role === "studio" ? "s" : null } }, rawRequest: {} } as never);
  };
  await expect(open("customer")).rejects.toThrow("not shared"); await expect(open("studio")).rejects.toThrow("not shared");
  expect(await waiting(t)).toEqual([expect.objectContaining({ kind: "picture", year: 2022, paint: "white" })]);
  await expect(call(decideCarRequest, "admin", t, { decision: "add_car", id, make: "A", model: "B", sizeKey: "suv" })).rejects.toThrow("does not fit");
  await call(decideCarRequest, "admin", t, { decision: "add_picture", id });
  expect(await call(getCarList, "customer", t)).toEqual({ added: [{ kind: "picture", id, make: "Hyundai", model: "Creta", year: 2022, paint: "white" }] });
  await expect(open("customer", tenant())).rejects.toMatchObject({ code: "permission-denied" });
  // Allowed now: it gets as far as the file, which this test never stored.
  await expect(open("customer")).rejects.toThrow("The stored file is gone.");
});
