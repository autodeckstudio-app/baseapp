import { beforeEach, describe, expect, it, vi } from "vitest";
import { paintTicket } from "../src/ticket.js";

const PATH = "t/vehicles/v1/cover.a.jpg", CUT = "t/vehicles/v1/cover.cut.new.webp";
let car: Record<string, unknown>, files: Map<string, Buffer>, deleteFails: boolean, meanwhile: () => void;
const gone = vi.fn(async () => undefined);
const snap = () => ({ exists: !!car, get: (k: string) => car?.[k] });
const ref = { get: async () => snap() };
const w = (made: unknown) => ({
  db: { collection: () => ({ doc: () => ref }), runTransaction: async (f: (tx: unknown) => unknown) => f({ get: async () => snap(), update: (_: unknown, d: object) => Object.assign(car, d) }) },
  bucket: { file: (p: string) => ({ download: async () => [files.get(p)], getMetadata: async () => [{ metadata: { ownerid: "me" } }], save: async (b: Buffer) => { files.set(p, b); }, delete: async () => { if (deleteFails && p === PATH) throw new Error("down"); files.delete(p); } }) },
  paint: async () => { meanwhile(); return made; }, id: () => "new",
}) as never;
const go = (made: unknown, ticket: object = { tenantId: "t", vehicleId: "v1", path: PATH }) => paintTicket({ delete: gone } as never, ticket, w(made));
const good = { ok: true, plate: true, webp: Buffer.from("w") };
beforeEach(() => { car = { tenantId: "t", photoUrl: PATH }; files = new Map([[PATH, Buffer.from("p")]]); deleteFails = false; meanwhile = () => undefined; gone.mockClear(); });

describe("a car photo becomes the studio picture", () => {
  it("puts the picture in place of the photo and removes the photo with the real plate", async () => {
    expect(await go(good)).toBe("painted");
    expect(car).toMatchObject({ photoUrl: CUT, photoReapQueue: [] });
    expect([...files.keys()]).toEqual([CUT]);
    expect(gone).toHaveBeenCalledOnce();
  });
  it("keeps the photo as it is when no clean picture can be made", async () => {
    expect(await go({ ok: false, why: "cut-off" })).toBe("kept");
    expect(car.photoUrl).toBe(PATH); expect(files.has(PATH)).toBe(true); expect(gone).toHaveBeenCalledOnce();
  });
  it("never overwrites a newer photo, or one the customer removed while it was being painted", async () => {
    meanwhile = () => { car.photoUrl = "t/vehicles/v1/cover.b.jpg"; };
    expect(await go(good)).toBe("gone");
    expect(car.photoUrl).toBe("t/vehicles/v1/cover.b.jpg"); expect(files.has(CUT)).toBe(false);
  });
  it("keeps the old photo on the clean-up list when it could not be removed", async () => {
    deleteFails = true;
    expect(await go(good)).toBe("painted");
    expect(car.photoReapQueue).toMatchObject([{ path: PATH, kind: "cover", attempts: 0 }]);
  });
  it("touches nothing outside the car's own photos", async () => {
    for (const path of ["t/vehicles/v2/cover.a.jpg", "t/vehicles/v1/rc.a.jpg", "t/vehicles/v1/cover./../x.jpg", 5]) expect(await go(good, { tenantId: "t", vehicleId: "v1", path })).toBe("gone");
    expect(files.size).toBe(1);
  });
});
