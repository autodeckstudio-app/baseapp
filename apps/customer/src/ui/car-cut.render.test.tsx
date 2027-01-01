import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { beforeEach, expect, it, vi } from "vitest";

const { read, shared, shown } = vi.hoisted(() => ({ read: vi.fn(), shared: vi.fn(), shown: [] as string[] }));
vi.mock("../lib/world-state", () => ({ showCar: (s: string) => { shown.push(s); }, wish: () => () => undefined, sweepCar: () => undefined, turnTo: () => undefined }));
vi.mock("../lib/vehicle-service", () => ({ resolveVehiclePhotoUrl: read, sharedCarUrl: shared }));
import type { Vehicle } from "@autodeck/core";
import { connectCarList } from "@autodeck/ui/car-list";
import { carCut, useWorldCar } from "./car-cut";
import { CarMark } from "./CarMark";
import { VisitScene } from "./VisitScene";

const seltos = { make: "Kia", model: "Seltos", year: 2024, color: "Glacier White", photoUrl: null };
const OWN = "t/vehicles/v/cover.cut.a1.webp";
const pics = (r: ReactTestRenderer) => r.root.findAll((n) => n.type === "img").map((n) => n.props["src"] as string);
const show = async (el: React.ReactElement) => { let r!: ReactTestRenderer; await act(async () => { r = create(el); }); return r; };
const InWorld = ({ photo }: { photo: string }) => { useWorldCar("punch-white", carCut({ ...seltos, photoUrl: photo })); return null; };
beforeEach(() => { read.mockReset(); shown.length = 0; });

it("picks their own picture first, then the same car in the same paint, then none", () => {
  expect(carCut({ ...seltos, photoUrl: OWN })).toMatchObject({ own: { photoUrl: OWN } });
  expect(carCut(seltos)).toEqual({ src: "/cars/real/kia-seltos-white.webp" });
  expect(carCut({ ...seltos, photoUrl: "t/vehicles/v/cover.a1.jpg" })).toEqual({ src: "/cars/real/kia-seltos-white.webp" });
  expect(carCut({ ...seltos, color: "Pewter Olive" })).toBeNull();
  expect(carCut(null)).toBeNull();
});

it("shows the real car, never another one while their picture is on its way", async () => {
  let arrive!: (u: string) => void;
  read.mockReturnValue(new Promise<string>((ok) => { arrive = ok; }));
  await show(<InWorld photo={OWN} />);
  expect(shown).toEqual([]);
  await act(async () => { arrive("https://files/own.webp"); });
  expect(shown).toEqual(["https://files/own.webp"]);
});

it("falls back to the studio picture when their own cannot be read", async () => {
  read.mockRejectedValue(new Error("offline"));
  await show(<InWorld photo={OWN} />);
  expect(shown).toEqual(["/cars/cut/punch-white.webp"]);
});

it("a visit keeps the same real car from work to ready", async () => {
  for (const picture of ["live", "covered", "lit", "none"] as const) {
    shown.length = 0; await show(<VisitScene picture={picture} look="punch-white" cut={carCut(seltos)} gutter={16} title="x" />);
    expect(shown, picture).toEqual(["/cars/real/kia-seltos-white.webp"]);
  }
});

// A car old enough that the photo library never gets one, so adding pictures cannot change this test.
it("a car we have no photo of gets the shared picture of the same car, once the list is in", async () => {
  connectCarList(async () => [{ kind: "picture", id: "p1", make: "Standard", model: "Herald", year: 2022, paint: "white" }]);
  shared.mockResolvedValue("https://files/shared.webp");
  const herald = { id: "v", make: "Standard", model: "Herald", year: 2022, color: "Polar White", photoUrl: null } as unknown as Vehicle;
  const r = await show(<><CarMark car={herald} /><CarMark car={{ ...herald, color: "Titan Grey" }} /></>);
  expect(shared).toHaveBeenCalledWith("p1");
  expect(pics(r)).toEqual(["https://files/shared.webp", expect.stringMatching(/^\/cars\/.*side\.webp$/)]);
  // A picture that cannot be read never leaves the row empty.
  shared.mockRejectedValue(new Error("offline"));
  expect(pics(await show(<CarMark car={herald} />))[0]).toMatch(/^\/cars\/.*side\.webp$/);
});
