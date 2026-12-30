// One photo of a car in, one clean picture out: the car alone, with the AutoDeck plate, standing on see-through ground.
// Works for any car, new or old, because nothing here knows a model. The apps put it in the studio scene.
import sharp from "sharp";
import { paintPlate, plateCorners, type Box } from "./plate.js";

export const MASK = 1024;
export const PLATE = 384;
export type Tools = {
  /** 3 x 1024 x 1024 in, how much each pixel is car (0 to 1) out. */
  mask: (input: Float32Array) => Promise<Float32Array>;
  /** 3 x 384 x 384 in, rows of [photo, x1, y1, x2, y2, kind, sure] out. */
  plates: (input: Float32Array) => Promise<Float32Array>;
};
/** Why a photo stays as it is. */
export type Refusal = "no-car" | "too-small" | "cut-off";
export type CarPicture = { ok: true; webp: Buffer; plate: boolean } | { ok: false; why: Refusal };

/** Every picture has the same frame, so the apps can stand any car on the same floor. */
export const FRAME = { width: 1200, height: 900, ground: 700, carWidth: 1160, carHeight: 640 } as const;
const WORK = 2000;

type Rgb = { data: Uint8Array; width: number; height: number };
type Area = { left: number; top: number; width: number; height: number };
const raw = (p: { data: Uint8Array; width: number; height: number }, channels: 1 | 3 | 4) => sharp(p.data, { raw: { width: p.width, height: p.height, channels } });
const rgbOf = async (s: sharp.Sharp): Promise<Rgb> => { const { data, info } = await s.removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true }); return { data, width: info.width, height: info.height }; };

/** Marks the largest joined-up part of a mask. */
export function biggest(on: Uint8Array, width: number): Uint8Array {
  const label = new Int32Array(on.length), stack = new Int32Array(on.length);
  let next = 0, best = 0, bestSize = 0;
  for (let start = 0; start < on.length; start++) {
    if (!on[start] || label[start]) continue;
    let top = 0, size = 0; next++;
    stack[top++] = start; label[start] = next;
    while (top) {
      const i = stack[--top], x = i % width; size++;
      for (const j of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) if (j >= 0 && j < on.length && on[j] && !label[j]) { label[j] = next; stack[top++] = j; }
    }
    if (size > bestSize) { bestSize = size; best = next; }
  }
  return Uint8Array.from(label, (l) => (best && l === best ? 1 : 0));
}

async function maskOf(photo: Rgb, tools: Tools): Promise<{ part: Uint8Array; sure: Float32Array }> {
  const { data } = await rgbOf(raw(photo, 3).resize(MASK, MASK, { fit: "fill" }));
  const n = MASK * MASK, input = new Float32Array(n * 3), mean = [0.485, 0.456, 0.406], dev = [0.229, 0.224, 0.225];
  for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) input[c * n + i] = (data[i * 3 + c] / 255 - mean[c]) / dev[c];
  const sure = await tools.mask(input);
  return { sure, part: biggest(Uint8Array.from(sure, (v) => (v > 0.45 ? 1 : 0)), MASK) };
}

function boxOf(part: Uint8Array): { x1: number; y1: number; x2: number; y2: number; size: number } | null {
  let x1 = MASK, y1 = MASK, x2 = -1, y2 = -1, size = 0;
  for (let i = 0; i < part.length; i++) if (part[i]) { const x = i % MASK, y = (i / MASK) | 0; if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y; size++; }
  return size ? { x1, y1, x2: x2 + 1, y2: y2 + 1, size } : null;
}

/** The car runs out of the photo when a real stretch of it lies on the photo's edge; a wheel or a bumper just touching it is fine. */
export function cutOff(part: Uint8Array, box: { x1: number; y1: number; x2: number; y2: number }): boolean {
  let left = 0, right = 0, top = 0, bottom = 0;
  for (let i = 0; i < MASK; i++) { left += part[i * MASK + 1]; right += part[i * MASK + MASK - 2]; top += part[MASK + i]; bottom += part[(MASK - 2) * MASK + i]; }
  const high = box.y2 - box.y1, wide = box.x2 - box.x1;
  return left > high * 0.18 || right > high * 0.18 || top > wide * 0.12 || bottom > wide * 0.3;
}

/** Soft edge, a hair inside the car, so nothing of the old background shows around it. */
async function edgeOf(m: { sure: Float32Array; part: Uint8Array }, width: number, height: number): Promise<Uint8Array> {
  const near = await raw({ data: m.part.map((v) => v * 255), width: MASK, height: MASK }, 1).blur(2.5).raw().toBuffer();
  const soft = Uint8Array.from(m.sure, (v, i) => (near[i * (near.length / m.sure.length)] > 8 ? Math.min(255, Math.max(0, (v - 0.35) * 510)) : 0));
  const big = await raw({ data: soft, width: MASK, height: MASK }, 1).resize(width, height, { fit: "fill", kernel: "cubic" }).extractChannel(0).raw().toBuffer();
  const thin = new Uint8Array(big.length);
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    let low = 255; const i = y * width + x;
    for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const v = big[i + j * width + k]; if (v < low) low = v; }
    thin[i] = low;
  }
  return raw({ data: thin, width, height }, 1).blur(0.8).extractChannel(0).raw().toBuffer();
}

async function findPlates(photo: Rgb, tools: Tools): Promise<Box[]> {
  const scale = Math.min(PLATE / photo.width, PLATE / photo.height), w = Math.round(photo.width * scale), h = Math.round(photo.height * scale);
  const left = Math.round((PLATE - w) / 2 - 0.1), top = Math.round((PLATE - h) / 2 - 0.1);
  const { data } = await rgbOf(raw(photo, 3).resize(w, h, { fit: "fill", kernel: "linear" }).extend({ left, top, right: PLATE - w - left, bottom: PLATE - h - top, background: { r: 114, g: 114, b: 114 } }));
  const n = PLATE * PLATE, input = new Float32Array(n * 3);
  for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) input[c * n + i] = data[i * 3 + c] / 255;
  const rows = await tools.plates(input), found: Box[] = [];
  for (let i = 0; i + 6 < rows.length; i += 7) if (rows[i + 6] > 0.45) found.push({ x1: (rows[i + 1] - left) / scale, y1: (rows[i + 2] - top) / scale, x2: (rows[i + 3] - left) / scale, y2: (rows[i + 4] - top) / scale });
  return found;
}

/** Stands the car on the common ground line with its shadow and a faint reflection. */
async function stand(photo: Rgb, edge: Uint8Array): Promise<Buffer> {
  let x1 = photo.width, y1 = photo.height, x2 = 0, y2 = 0;
  for (let y = 0; y < photo.height; y++) for (let x = 0; x < photo.width; x++) if (edge[y * photo.width + x] > 60) { if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y; }
  const four = new Uint8Array(photo.width * photo.height * 4);
  for (let i = 0; i < edge.length; i++) { four[i * 4] = photo.data[i * 3]; four[i * 4 + 1] = photo.data[i * 3 + 1]; four[i * 4 + 2] = photo.data[i * 3 + 2]; four[i * 4 + 3] = edge[i]; }
  const area: Area = { left: x1, top: y1, width: x2 - x1 + 1, height: y2 - y1 + 1 };
  const s = Math.min(FRAME.carWidth / area.width, FRAME.carHeight / area.height), w = Math.round(area.width * s), h = Math.round(area.height * s);
  const car = await raw({ data: four, width: photo.width, height: photo.height }, 4).extract(area).resize(w, h, { fit: "fill", kernel: "lanczos3" }).raw().toBuffer();
  const left = Math.round((FRAME.width - w) / 2), top = FRAME.ground - h;
  // The lowest point of the car in every column: wheels, sills and bumper each meet the floor where they really are.
  const low = new Float32Array(w).fill(-1);
  for (let x = 0; x < w; x++) for (let y = h - 1; y >= 0; y--) if (car[(y * w + x) * 4 + 3] > 120) { low[x] = y; break; }
  for (let x = 1; x < w; x++) if (low[x] < 0) low[x] = low[x - 1];
  for (let x = w - 2; x >= 0; x--) if (low[x] < 0) low[x] = low[x + 1];
  const size = FRAME.width * FRAME.height, mirror = new Uint8Array(size * 4), dark = new Uint8Array(size), deep = Math.round(h * 0.3), thick = Math.round(h * 0.1);
  for (let x = 0; x < w; x++) {
    const b = Math.round(low[x]);
    for (let d = 0; d < Math.min(deep, b); d++) {
      const y = top + b + d; if (y >= FRAME.height) break;
      const from = ((b - d) * w + x) * 4, to = (y * FRAME.width + left + x) * 4;
      mirror[to] = car[from]; mirror[to + 1] = car[from + 1]; mirror[to + 2] = car[from + 2]; mirror[to + 3] = car[from + 3] * 0.3 * (1 - d / deep) ** 1.7;
    }
    for (let y = Math.max(0, top + b - thick); y < Math.min(FRAME.height, top + b + thick / 3); y++) dark[y * FRAME.width + left + x] = 235;
  }
  const shade = await raw({ data: dark, width: FRAME.width, height: FRAME.height }, 1).blur(Math.max(1, h * 0.024)).extractChannel(0).raw().toBuffer();
  const ground = new Uint8Array(size * 4);
  for (let i = 0; i < size; i++) ground[i * 4 + 3] = shade[i];
  const as = { raw: { width: FRAME.width, height: FRAME.height, channels: 4 as const } };
  const glow = await sharp(mirror, as).blur(2.4).png().toBuffer();
  return sharp(ground, as).composite([{ input: glow }, { input: car, raw: { width: w, height: h, channels: 4 }, left, top }]).webp({ quality: 84, alphaQuality: 90, effort: 5 }).toBuffer();
}

export async function carPicture(photo: Buffer, tools: Tools): Promise<CarPicture> {
  const whole = await rgbOf(sharp(photo, { limitInputPixels: 80_000_000 }).rotate().resize(2600, 2600, { fit: "inside", withoutEnlargement: true }));
  let m = await maskOf(whole, tools);
  const box = boxOf(m.part);
  if (!box || box.size < MASK * MASK * 0.02) return { ok: false, why: "no-car" };
  if (cutOff(m.part, box)) return { ok: false, why: "cut-off" };
  const kx = whole.width / MASK, ky = whole.height / MASK, wide = (box.x2 - box.x1) * kx;
  if (wide < 500) return { ok: false, why: "too-small" };
  const pad = wide * 0.05, left = Math.max(0, Math.floor(box.x1 * kx - pad)), top = Math.max(0, Math.floor(box.y1 * ky - pad));
  const area: Area = { left, top, width: Math.min(whole.width, Math.ceil(box.x2 * kx + pad)) - left, height: Math.min(whole.height, Math.ceil(box.y2 * ky + pad)) - top };
  // A car that is small in its photo is looked at again on its own, for a sharp edge.
  const again = area.width < whole.width * 0.62;
  const near = await rgbOf(raw(whole, 3).extract(area).resize({ width: WORK, kernel: "lanczos3" }));
  let edge: Uint8Array;
  if (again) { m = await maskOf(near, tools); edge = await edgeOf(m, near.width, near.height); }
  else {
    const all = await edgeOf(m, whole.width, whole.height);
    edge = await raw({ data: all, width: whole.width, height: whole.height }, 1).extract(area).resize(near.width, near.height, { fit: "fill", kernel: "cubic" }).extractChannel(0).raw().toBuffer();
  }
  let plate = false;
  for (const b of await findPlates(near, tools)) {
    const cx = Math.round((b.x1 + b.x2) / 2), cy = Math.round((b.y1 + b.y2) / 2);
    if (!(edge[cy * near.width + cx] > 128) || b.x2 - b.x1 < 30) continue;
    const at = (x: number, y: number) => (Math.min(near.height - 1, Math.max(0, Math.floor(y))) * near.width + Math.min(near.width - 1, Math.max(0, Math.floor(x)))) * 3;
    const grey = (x: number, y: number) => { const i = at(x, y); return near.data[i] * 0.299 + near.data[i + 1] * 0.587 + near.data[i + 2] * 0.114; };
    const strongest = (x: number, y: number) => { const i = at(x, y); return Math.max(near.data[i], near.data[i + 1], near.data[i + 2]); };
    await paintPlate(near.data, near.width, near.height, plateCorners([grey, strongest], b));
    plate = true;
  }
  return { ok: true, plate, webp: await stand(near, edge) };
}
