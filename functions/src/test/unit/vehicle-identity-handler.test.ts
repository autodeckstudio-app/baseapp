import { beforeEach, describe, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ rows: [] as any[], archived: null as any, set: vi.fn(), update: vi.fn(), uid: "owner", role: "customer" }));
vi.mock("../../middleware/auth.js", () => ({ extractUser: () => ({ uid: h.uid, claims: { tenantId: "tenant", role: h.role } }), assertRole: vi.fn(), assertTenant: vi.fn() }));
vi.mock("../../middleware/rateLimit.js", () => ({ enforceRateLimit: vi.fn(), subjectFrom: () => "owner" }));
vi.mock("../../middleware/audit.js", () => ({ writeAuditLog: vi.fn() }));
vi.mock("firebase-admin/firestore", () => ({ getFirestore: () => ({
  collection: () => { const q: any = { where: () => q, doc: (id = "new") => ({ id, isDoc: true }) }; return q; },
  runTransaction: async (fn: any) => fn({ get: async (ref: any) => ref.isDoc ? { exists: !!h.archived, data: () => h.archived } : { docs: h.rows.map((v) => ({ id: v.id, data: () => v })) }, set: h.set, update: h.update }),
}) }));
import { createVehicle } from "../../functions/vehicle/createVehicle.js";
import { updateVehicle } from "../../functions/vehicle/updateVehicle.js";
import { restoreVehicle } from "../../functions/vehicle/restoreVehicle.js";
vi.mock('../../lib/customer-identity.js',()=>({resolveCustomerDocId:async(_db:any,_c:any,_t:any,uid:string)=>uid,requireCustomerDocId:async(_db:any,_c:any,_t:any,uid:string)=>uid}));
const data = { registrationNumber: "MH40CQ3182", make: "Maruti Suzuki", model: "Fronx", year: 2022, color: "White" };
const req = (payload: any): any => ({ data: payload });
const row = (plate: string, deletedAt: string | null = null) => ({ id: "original", registrationNumber: plate, deletedAt, tenantId: "tenant", ownerId: "owner", make: "Maruti Suzuki", model: "Fronx", year: 2022, color: "White" });
beforeEach(() => { h.rows = []; h.archived = null; h.role = "customer"; vi.clearAllMocks(); });
describe("vehicle identity handlers", () => {
  it("creates a different registration even with identical car details", async () => {
    h.rows = [row("MH40CQ3181", "2026-10-01")];
    const out: any = await createVehicle.run(req(data));
    expect(out.vehicle.id).toBe("new"); expect(h.set).toHaveBeenCalledOnce();
  });
  it("does not create a live duplicate with plate formatting differences", async () => {
    h.rows = [row("MH 40 CQ 3182")];
    await expect(createVehicle.run(req(data))).rejects.toMatchObject({ code: "already-exists", details: { vehicleId: "original" } });
    expect(h.set).not.toHaveBeenCalled();
  });
  it("does not create an archived duplicate even with the old new-car override", async () => {
    h.rows = [row("mh 40 cq 3182", "2026-10-01")];
    await expect(createVehicle.run(req({ ...data, archivedChoice: "new" }))).rejects.toMatchObject({ code: "failed-precondition", details: { vehicleId: "original" } });
    expect(h.set).not.toHaveBeenCalled();
  });
  it("restores the original row by id without creating any row", async () => {
    h.archived = row("MH40CQ3182", "2026-10-01"); h.rows = [h.archived];
    expect(await restoreVehicle.run(req({ vehicleId: "original" }))).toEqual({ vehicleId: "original", restored: true });
    expect(h.update).toHaveBeenCalledWith(expect.objectContaining({ id: "original" }), expect.objectContaining({ deletedAt: null }));
    expect(h.set).not.toHaveBeenCalled();
  });
  it("takes the size from the car list for a customer, whatever size was sent", async () => {
    const out: any = await createVehicle.run(req({ ...data, category: "hatchback" }));
    expect(out.vehicle.category).toBe("suv");
  });
  it("keeps the size sent for a car that is not listed", async () => {
    const out: any = await createVehicle.run(req({ ...data, make: "Rolls-Royce", model: "Ghost", category: "sedan" }));
    expect(out.vehicle.category).toBe("sedan");
  });
  it("lets staff pick the size, and fills it when they leave it out", async () => {
    h.role = "studio";
    expect(((await createVehicle.run(req({ ...data, category: "van" }))) as any).vehicle.category).toBe("van");
    expect(((await createVehicle.run(req(data))) as any).vehicle.category).toBe("suv");
  });
  it("keeps the size right when a customer edits the car", async () => {
    h.archived = { ...row("MH40CQ3182"), category: "suv" };
    await updateVehicle.run(req({ vehicleId: "original", category: "hatchback" }));
    expect(h.update).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ category: "suv" }));
    await updateVehicle.run(req({ vehicleId: "original", model: "Swift" }));
    expect(h.update).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ category: "hatchback" }));
    await updateVehicle.run(req({ vehicleId: "original", color: "Red" }));
    expect(h.update.mock.lastCall![1]).not.toHaveProperty("category");
  });
});
