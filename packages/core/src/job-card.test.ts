/* eslint-disable @typescript-eslint/no-non-null-assertion -- test fixtures are built so these values exist; a missing value fails the test. */
import { describe, expect, it } from "vitest";
import { cardServiceIds, cardTeam, cardTrack, checksAnswered, currentPart, fittedArea, partDone, partProgress, workFocus, workParts, type CardService, type WorkTicks } from "./job-card.js";

const S: Record<string, CardService> = {
  wash: { name: "Regular Wash", category: "washing", description: "" },
  premium: { name: "Premium Wash", category: "washing", description: "" },
  film: { name: "NAR M190", category: "ppf", description: "", coverageLevel: "full_body" },
  front: { name: "NAR M190 Full Front", category: "ppf", description: "" },
  ceramic: { name: "Kovalent Graphene", category: "ceramic", description: "" },
  brakes: { name: "Brake Pads, Shoes, Discs & Drums", category: "garage", description: "" },
  look: { name: "First-look Assessment", category: "garage", description: "" },
  tint: { name: "3M Crystalline", category: "modifications", description: "" },
  pickup: { name: "Pickup", category: "pickup", description: "" },
} as never;
const of = (id: string) => S[id];
const card = (...ids: string[]) => workParts({ serviceId: ids[0]!, lines: ids.map((id) => ({ serviceId: id, name: S[id]!.name })) }, of);
const tick = (ids: string[], at = "2026-12-25T05:00:00.000Z"): WorkTicks => Object.fromEntries(ids.map((id) => [id, { at, by: "raj", byName: "Raj" }]));
const all = (p: { steps: { id: string }[] }) => p.steps.map((s) => s.id);

describe("each service has its own list", () => {
  it("wash lists its steps, film its panels, a repair its own checks", () => {
    expect(card("wash")[0]!.steps.map((s) => s.label)).toEqual(["Foam wash and rinse", "Dried with a soft cloth", "Mats and inside glass", "Vacuum"]);
    expect(card("film")[0]!.steps).toHaveLength(8);
    expect(card("brakes")[0]).toMatchObject({ team: "garage", trade: "garage", fits: null });
    expect(card("ceramic")[0]).toMatchObject({ team: "studio", trade: "coat", fits: { kind: "ceramic", area: "full_body" } });
    expect(card("tint")[0]).toMatchObject({ team: "studio", trade: "film", fits: null });
  });
  it("the area comes from the service", () => {
    expect(fittedArea(S["front"]!)).toBe("full_front");
    expect(fittedArea({ name: "NAR E190", coverageLevel: "high_impact" })).toBe("high_impact");
    expect(fittedArea(S["film"]!)).toBe("full_body");
  });
  it("an approved quote replaces the garage's list, never a studio one", () => {
    const lines = [{ kind: "part" as const, label: "Lower arm", amountPaise: 300000 }, { kind: "labour" as const, label: "Fitting", amountPaise: 50000 }];
    const [p] = workParts({ serviceId: "look", workLines: lines }, of);
    expect(p!.steps).toEqual([{ id: "booked-0:q0", label: "Lower arm", sub: "Part", amountPaise: 300000, part: true }, { id: "booked-0:q1", label: "Fitting", sub: "Labour", amountPaise: 50000 }]);
    expect(workParts({ serviceId: "ceramic", workLines: lines }, of)[0]!.steps[0]!.label).toBe("Washed and clay cleaned");
  });
  it("approved extra work joins the card; pending and refused do not, and pickup is not work", () => {
    const extra = (id: string, status: string) => ({ id, serviceId: "brakes", serviceName: "Brakes", status });
    const parts = workParts({ serviceId: "wash", lines: [{ serviceId: "wash", name: "Wash" }, { serviceId: "pickup", name: "Pickup" }] }, of, [extra("a", "approved"), extra("b", "pending"), extra("c", "rejected")]);
    expect(parts.map((p) => p.lineId)).toEqual(["extra-a", "booked-0"]);
  });
  it("a service that no longer exists still gets one step", () => {
    expect(workParts({ serviceId: "gone", lines: [{ serviceId: "gone", name: "Old work" }] }, of)[0]!.steps).toEqual([{ id: "booked-0:main", label: "Old work" }]);
  });
});

describe("order, progress and teams", () => {
  it("garage first, then wash, then film, then ceramic, whatever the booking order", () => {
    expect(card("ceramic", "film", "wash", "brakes").map((p) => p.lineId)).toEqual(["booked-3", "booked-2", "booked-1", "booked-0"]);
  });
  it("the car belongs to the team of the part being worked", () => {
    const parts = card("film", "brakes"), garage = parts[0]!;
    expect(cardTeam(parts, {})).toBe("garage");
    expect(cardTeam(parts, tick(all(garage)))).toBe("studio");
    expect(currentPart(parts, tick(parts.flatMap(all)))).toBeNull();
    expect(cardTeam(parts, tick(parts.flatMap(all)))).toBe("studio");
  });
  it("a finished film waits for its name before the next part starts", () => {
    const parts = card("film", "ceramic"), film = parts[0]!;
    expect(workFocus(parts, {}, {})).toMatchObject({ part: { lineId: "booked-0" }, last: false, unanswered: true });
    expect(workFocus(parts, tick(all(film)), {})).toMatchObject({ part: { lineId: "booked-0" }, unanswered: true });
    expect(workFocus(parts, tick(all(film)), { "booked-0": {} })).toMatchObject({ part: { lineId: "booked-1" }, last: true });
    expect(workFocus(parts, tick(parts.flatMap(all)), { "booked-0": {}, "booked-1": {} })).toEqual({ part: null, last: true, unanswered: false });
  });
  it("a part that is on its way is not done", () => {
    const [p] = workParts({ serviceId: "look", workLines: [{ kind: "part", label: "Arm", amountPaise: 1 }] }, of);
    const r = partProgress(p!, { "booked-0:q0": { at: "x", by: "r", byName: "Raj", waiting: "3 pm" } });
    expect(r).toMatchObject({ done: 0, total: 1, finished: false });
    expect(r.waiting).toHaveLength(1);
  });
  it("ticks answer the final checks they stand for", () => {
    const parts = card("wash");
    expect(checksAnswered(parts, [S["wash"]!], ["booked-0:foam", "booked-0:vacuum"])).toEqual(["wash_exterior"]);
  });
  it("the button names the work", () => {
    expect([card("wash"), card("film"), card("ceramic"), card("brakes")].map(([p]) => partDone(p!))).toEqual(["Wash done", "PPF done", "Ceramic done", "Work done"]);
  });
});

describe("the line under the car", () => {
  const now = (t: { label: string; state: string }[]) => t.find((s) => s.state === "now")?.label;
  it("follows the kind of work", () => {
    expect(cardTrack(card("film"), {}, "work", false).map((s) => s.label)).toEqual(["Prepare", "Fit", "Dry outside", "Check"]);
    expect(now(cardTrack(card("film"), {}, "work", false))).toBe("Prepare");
    expect(now(cardTrack(card("film"), tick(["booked-0:prep"]), "work", false))).toBe("Fit");
    expect(now(cardTrack(card("ceramic"), {}, "dry", false))).toBe("Dry outside");
    expect(now(cardTrack(card("wash"), tick(["booked-0:foam", "booked-0:dry"]), "work", false))).toBe("Inside");
  });
  it("shows the price step only for a car that needed a price", () => {
    expect(cardTrack(card("brakes"), {}, "work", false).map((s) => s.label)).toEqual(["Car in", "Work", "Test drive"]);
    expect(now(cardTrack(card("look"), {}, "ok", true))).toBe("Price");
  });
  it("both teams read Garage, Studio, Ready", () => {
    const parts = card("film", "brakes");
    expect(now(cardTrack(parts, {}, "work", false))).toBe("Garage");
    expect(now(cardTrack(parts, tick(all(parts[0]!)), "work", false))).toBe("Studio");
    expect(cardTrack(parts, {}, "give", false).every((s) => s.state === "done")).toBe(true);
  });
  it("two studio services name both", () => {
    expect(cardTrack(card("film", "ceramic"), {}, "work", false).map((s) => s.label)).toEqual(["PPF", "Ceramic", "Check"]);
  });
});

describe("the services a card loads", () => {
  it("skips a price change, a corrected size, typed garage lines and work nobody agreed", () => {
    const extra = (o: object) => ({ serviceId: "x", status: "approved", ...o });
    expect(cardServiceIds({ serviceId: "a", lines: [{ serviceId: "a" }, { serviceId: "b" }] }, [
      extra({ serviceId: "c" }), extra({ serviceId: "price-change", priceImpact: -500 }), extra({ serviceId: "size", carSize: "suv" }), extra({ serviceId: "garage-extra" }), extra({ serviceId: "d", status: "pending" }),
    ])).toEqual(["a", "b", "c"]);
  });
});
