// The AutoDeck plate, laid exactly over the car's own number plate.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

export type Box = { x1: number; y1: number; x2: number; y2: number };
export type Point = [number, number];
export type Quad = [Point, Point, Point, Point];
type Light = (x: number, y: number) => number;

/** The finder gives an upright box. The real plate leans with the car, so its top and bottom edges are looked for inside.
 *  Every way of measuring light is tried and the clearest edges win: a red plate on a black bumper hardly shows in plain grey. */
export function plateCorners(lights: Light[], box: Box): Quad {
  return lights.map((light) => cornersIn(light, box)).reduce((a, b) => (b.score > a.score ? b : a)).corners;
}

function cornersIn(light: Light, box: Box): { score: number; corners: Quad } {
  const W = 160, w = box.x2 - box.x1, s = W / w, pad = 0.22 * W, h = (box.y2 - box.y1) * s;
  const cols = Math.round(W + 2 * pad), rows = Math.round(h + 2 * pad), left = pad, mid = pad + W / 2, top = pad, bottom = pad + h;
  // A small picture of the plate and a little around it; each pixel is the average of what it covers.
  const n = Math.max(1, Math.min(6, Math.round(1 / s))), g = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    let sum = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) sum += light(box.x1 + (x - pad + (i + 0.5) / n) / s, box.y1 + (y - pad + (j + 0.5) / n) / s);
    g[y * cols + x] = sum / (n * n) / 255;
  }
  const at = Array.from({ length: 48 }, (_, i) => left + W * (0.04 + (0.92 * i) / 47));
  const edge = (mean: number, lean: number) => {
    let sum = 0;
    for (const x of at) {
      const y = Math.min(rows - 2, Math.max(1, Math.round(mean + lean * (x - mid)))), c = Math.round(x);
      sum += Math.min(0.25, Math.max(-0.25, g[(y + 1) * cols + c] - g[(y - 1) * cols + c]));
    }
    return Math.abs(sum / at.length);
  };
  const best = (mean: number, lean: number, from: number, to: number, leans: number[]) => {
    let found = { score: -1, mean, lean };
    for (let d = from; d < to; d += 1) for (const k of leans) {
      const score = edge(mean + d, lean + k) - 0.001 * Math.abs(d) - 0.1 * Math.abs(k);
      if (score > found.score) found = { score, mean: mean + d, lean: lean + k };
    }
    return found;
  };
  let pick = { score: -1, up: { mean: top, lean: 0 }, down: { mean: bottom, lean: 0 } };
  // A car seen from its corner leans its plate by up to 45 degrees; a flat box cannot hold such a plate, so it is skipped there.
  for (let i = -50; i <= 50; i++) {
    const lean = i * 0.02, rise = (Math.abs(lean) * W) / 2;
    // No plate is close to square, even seen from the side: a tall box means a leaning plate.
    if (Math.abs(lean) * W > h * 0.72 || h - Math.abs(lean) * W > 0.85 * W) continue;
    const up = best(top + rise, lean, -0.16 * h, 0.2 * h, [-0.02, 0, 0.02]), down = best(bottom - rise, lean, -0.2 * h, 0.16 * h, [-0.04, -0.02, 0, 0.02, 0.04]);
    if (up.score + down.score > pick.score && down.mean - up.mean > 0.3 * (h - 2 * rise)) pick = { score: up.score + down.score, up, down };
  }
  const back = (x: number, line: { mean: number; lean: number }): Point => [box.x1 + (x - pad) / s, box.y1 + (line.mean + line.lean * (x - mid) - pad) / s];
  return { score: pick.score, corners: [back(left, pick.up), back(left + W, pick.up), back(left + W, pick.down), back(left, pick.down)] };
}

/** Maps picture points to plate points (0 to 1), so every pixel of the picture asks the plate for its colour. */
export function toPlate(q: Quad): (x: number, y: number) => Point {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3, d = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / d, h = (dx1 * sy - sx * dy1) / d;
  const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, c = x0, e = y1 - y0 + g * y1, f = y3 - y0 + h * y3, i = y0;
  const A = f - i * h, B = c * h - b, C = b * i - c * f, D = i * g - e, E = a - c * g, F = c * e - a * i, G = e * h - f * g, H = b * g - a * h, I = a * f - b * e;
  return (x, y) => { const w = G * x + H * y + I; return [(A * x + B * y + C) / w, (D * x + E * y + F) / w]; };
}

const HIGH = 300;
async function plateArt(ratio: number): Promise<{ data: Buffer; width: number; height: number }> {
  const width = Math.round(HIGH * ratio), name = await sharp(await readFile(join(import.meta.dirname, "..", "assets", "plate-name.png"))).resize({ width: Math.round(width * 0.8), height: HIGH / 2, fit: "inside" }).toBuffer();
  const frame = Buffer.from(`<svg width="${width}" height="${HIGH}"><rect width="100%" height="100%" rx="26" fill="#141416"/><rect x="6" y="6" width="${width - 12}" height="${HIGH - 12}" rx="24" fill="none" stroke="#606164" stroke-width="5"/></svg>`);
  const data = await sharp(frame).composite([{ input: name }]).ensureAlpha().raw().toBuffer();
  return { data, width, height: HIGH };
}

/** Paints the plate into an RGB picture, a touch larger than the old one so nothing of it shows. */
export async function paintPlate(rgb: Uint8Array, width: number, height: number, corners: Quad): Promise<void> {
  const cx = corners.reduce((s, p) => s + p[0], 0) / 4, cy = corners.reduce((s, p) => s + p[1], 0) / 4;
  const q = corners.map(([x, y]) => [cx + (x - cx) * 1.08, cy + (y - cy) * 1.1]) as Quad;
  const far = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const wide = far(q[0], q[1]), art = await plateArt(Math.min(6, Math.max(1.6, wide / ((far(q[0], q[3]) + far(q[1], q[2])) / 2))));
  const map = toPlate(q), n = Math.max(2, Math.min(5, Math.ceil(art.width / wide)));
  const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]);
  for (let y = Math.max(0, Math.floor(Math.min(...ys))); y < Math.min(height, Math.max(...ys) + 1); y++) for (let x = Math.max(0, Math.floor(Math.min(...xs))); x < Math.min(width, Math.max(...xs) + 1); x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const [u, v] = map(x + (i + 0.5) / n, y + (j + 0.5) / n);
      if (u < 0 || v < 0 || u >= 1 || v >= 1) continue;
      const k = (Math.floor(v * art.height) * art.width + Math.floor(u * art.width)) * 4, o = art.data[k + 3];
      r += art.data[k] * o; g += art.data[k + 1] * o; b += art.data[k + 2] * o; a += o;
    }
    if (!a) continue;
    const at = (y * width + x) * 3, cover = a / (255 * n * n);
    rgb[at] = rgb[at] * (1 - cover) + (r / a) * cover; rgb[at + 1] = rgb[at + 1] * (1 - cover) + (g / a) * cover; rgb[at + 2] = rgb[at + 2] * (1 - cover) + (b / a) * cover;
  }
}
