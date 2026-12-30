import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { beforeEach, expect, it, vi } from "vitest";

const read = vi.hoisted(() => vi.fn());
vi.mock("../lib/vehicle-service", () => ({ resolveVehiclePhotoUrl: read }));
import { carCut } from "./car-cut";
import { CarInDark } from "./CarStage";
import { VisitScene } from "./VisitScene";

const seltos = { make: "Kia", model: "Seltos", year: 2024, color: "Glacier White", photoUrl: null };
const OWN = "t/vehicles/v/cover.cut.a1.webp";
const pics = (r: ReactTestRenderer) => r.root.findAll((n) => n.type === "img").map((n) => n.props["src"] as string);
const show = async (el: React.ReactElement) => { let r!: ReactTestRenderer; await act(async () => { r = create(el); }); return r; };
beforeEach(() => { read.mockReset(); });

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
  const r = await show(<CarInDark look="punch-white" cut={carCut({ ...seltos, photoUrl: OWN })} />);
  expect(pics(r)).toEqual([]);
  await act(async () => { arrive("https://files/own.webp"); });
  expect(pics(r)).toEqual(["https://files/own.webp"]);
});

it("falls back to the studio picture when their own cannot be read", async () => {
  read.mockRejectedValue(new Error("offline"));
  expect(pics(await show(<CarInDark look="punch-white" cut={carCut({ ...seltos, photoUrl: OWN })} />))).toEqual(["/cars/punch-white-side-dark.webp"]);
});

it("a visit keeps the same real car from work to ready", async () => {
  for (const picture of ["live", "covered", "lit", "none"] as const) {
    const all = pics(await show(<VisitScene picture={picture} look="punch-white" cut={carCut(seltos)} gutter={16} title="x" />));
    expect(new Set(all), picture).toEqual(new Set(["/cars/real/kia-seltos-white.webp"]));
  }
});
