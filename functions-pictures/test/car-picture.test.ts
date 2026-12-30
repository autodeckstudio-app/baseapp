import { beforeAll, describe, expect, it } from "vitest";
import sharp from "sharp";
import { biggest, carPicture, cutOff, FRAME, MASK, PLATE, type Tools } from "../src/car-picture.js";
import { plateCorners, toPlate, type Quad } from "../src/plate.js";

/** A white block on grey stands in for the car; the "tools" find exactly that block and one plate on it. */
const W = 1600, H = 1200;
let photo: Buffer;
const block = (x1: number, y1: number, x2: number, y2: number, plate = true): Tools => ({
  mask: async () => Float32Array.from({ length: MASK * MASK }, (_, i) => { const x = ((i % MASK) / MASK) * W, y = (((i / MASK) | 0) / MASK) * H; return x >= x1 && x < x2 && y >= y1 && y < y2 ? 1 : 0; }),
  plates: async () => (plate ? Float32Array.from([0, PLATE * 0.4, PLATE * 0.5, PLATE * 0.6, PLATE * 0.56, 0, 0.9]) : new Float32Array(0)),
});
beforeAll(async () => {
  photo = await sharp({ create: { width: W, height: H, channels: 3, background: "#777" } }).composite([{ input: { create: { width: 1200, height: 600, channels: 3, background: "#fff" } }, left: 200, top: 300 }]).jpeg().toBuffer();
});

describe("one photo in, one picture out", () => {
  it("stands the car on the common ground line, on see-through ground, with the plate on", async () => {
    const made = await carPicture(photo, block(200, 300, 1400, 900));
    if (!made.ok) throw new Error(made.why);
    expect(made.plate).toBe(true);
    const { data, info } = await sharp(made.webp).raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height, info.channels]).toEqual([FRAME.width, FRAME.height, 4]);
    const at = (x: number, y: number) => [...data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4)];
    expect(at(600, FRAME.ground - 200)[3]).toBe(255);
    expect(at(600, FRAME.ground - 10)[3]).toBeGreaterThan(250);
    expect(at(4, 4)[3]).toBe(0);
    // The plate is dark on the white block; the paint beside it is untouched.
    let dark = 0; for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 250 && data[i] < 40) dark++;
    expect(dark).toBeGreaterThan(2000);
    expect(at(300, FRAME.ground - 60).slice(0, 3).every((v) => v > 240)).toBe(true);
  });
  it("leaves the photo alone when the car is not all there, too small, or not there", async () => {
    expect(await carPicture(photo, block(0, 0, 900, 1200))).toEqual({ ok: false, why: "cut-off" });
    expect(await carPicture(photo, block(600, 500, 1000, 760))).toEqual({ ok: false, why: "too-small" });
    expect(await carPicture(photo, block(0, 0, 0, 0))).toEqual({ ok: false, why: "no-car" });
  });
  it("still makes the picture when no plate is found", async () => {
    expect(await carPicture(photo, block(200, 300, 1400, 900, false))).toMatchObject({ ok: true, plate: false });
  });
});

describe("the pieces", () => {
  it("keeps only the largest joined part", () => {
    expect([...biggest(Uint8Array.from([1, 0, 1, 1, 0, 0, 0, 0, 1]), 3)]).toEqual([1, 0, 0, 1, 0, 0, 0, 0, 0]);
  });
  it("lets a wheel touch the edge of the photo, but not half a car", () => {
    const part = new Uint8Array(MASK * MASK), box = { x1: 0, y1: 300, x2: 900, y2: 700 };
    for (let y = 650; y < 700; y++) part[y * MASK + 1] = 1;
    expect(cutOff(part, box)).toBe(false);
    for (let y = 300; y < 700; y++) part[y * MASK + 1] = 1;
    expect(cutOff(part, box)).toBe(true);
  });
  it("finds the lean of a plate inside its upright box", () => {
    const top = (x: number) => 100 + (x - 100) * 0.12, grey = (x: number, y: number) => (x > 100 && x < 420 && y > top(x) && y < top(x) + 80 ? 240 : 30);
    const q = plateCorners([grey], { x1: 100, y1: 100, x2: 420, y2: 218 });
    [[100, 100], [420, 138.4], [420, 218.4], [100, 180]].forEach(([x, y], i) => { expect(Math.abs(q[i][0] - x)).toBeLessThan(3); expect(Math.abs(q[i][1] - y)).toBeLessThan(6); });
  });
  it("finds a plate that leans steeply, on a car seen from its corner", () => {
    const top = (x: number) => 300 - (x - 100) * 0.8, grey = (x: number, y: number) => (x > 100 && x < 300 && y > top(x) && y < top(x) + 100 ? 235 : 40);
    const q = plateCorners([grey], { x1: 100, y1: 140, x2: 300, y2: 400 });
    [[100, 300], [300, 140], [300, 240], [100, 400]].forEach(([x, y], i) => { expect(Math.abs(q[i][0] - x)).toBeLessThan(3); expect(Math.abs(q[i][1] - y)).toBeLessThan(8); });
  });
  it("finds a red plate on a black bumper, and is not fooled by its lettering", () => {
    const on = (y: number, plate: number, words: number, bumper: number) => (y > 100 && y < 200 ? (y > 130 && y < 170 ? words : plate) : bumper);
    const inside = (light: (y: number) => number) => (x: number, y: number) => (x > 100 && x < 420 ? light(y) : 40);
    const q = plateCorners([inside((y) => on(y, 62, 220, 40)), inside((y) => on(y, 200, 235, 40))], { x1: 100, y1: 100, x2: 420, y2: 200 });
    [100, 100, 200, 200].forEach((y, i) => expect(Math.abs(q[i][1] - y)).toBeLessThan(6));
  });
  it("maps the four corners of the old plate to the four corners of ours", () => {
    const q: Quad = [[10, 20], [210, 40], [205, 95], [12, 70]], map = toPlate(q);
    [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([u, v], i) => { const [a, b] = map(...q[i]); expect(a).toBeCloseTo(u, 6); expect(b).toBeCloseTo(v, 6); });
  });
});
