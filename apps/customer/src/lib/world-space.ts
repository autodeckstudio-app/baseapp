// The studio world (owner, 1 Jan 2027): one hall that stays behind the whole app. This file is only numbers, so it can be
// tested: where the places are, where the camera stands for each, and how a point in the hall lands on the screen.
// Metres. x to the right, y away from the door of the app, z up. The car stands on the round stage at 0, 0.

/** Where the customer is. `book` is any sheet: the whole car, small, above its edge. `quiet` is any page of words: the same hall from further back, dimmed. */
export type Spot = "home" | "service" | "paint" | "glass" | "wheel" | "book" | "bay" | "club" | "cars" | "store" | "quiet" | "gate";
export type Pose = { x: number; y: number; z: number; /** Turned to the right, radians. */ turn: number; /** Where eye height sits on the screen, 0 top to 1 bottom. */ eye: number };
const pose = (x: number, y: number, z: number, eye: number, turn = 0): Pose => ({ x, y, z, turn, eye });
export const POSES: Record<Spot, Pose> = {
  home: pose(0, -8.3, 1.3, 0.36),
  service: pose(0.1, -7.5, 1.15, 0.27),
  paint: pose(-1.1, -7.5, 0.95, 0.27, 0.146),
  glass: pose(0.15, -5.7, 1.35, 0.27),
  wheel: pose(0.1, -5.5, 0.75, 0.25),
  book: pose(0, -11.4, 1.5, 0.13),
  bay: pose(11, -8.3, 1.3, 0.34),
  club: pose(3.95, 3.7, 1.5, 0.36),
  cars: pose(0, -8.1, 1.05, 0.33),
  store: pose(-3.95, 4.3, 1.8, 0.36),
  quiet: pose(0, -9.4, 1.9, 0.24),
  gate: pose(0, -4.6, 1.5, 0.42),
};
export type Parking = "stage" | "bay";
export const PARKING: Record<Parking, readonly [number, number]> = { stage: [0, 0], bay: [11, 0] };
/** What a customer can touch in the hall, at the height of its name. */
export const PLACES = { store: [-3.95, 10, 5.5], club: [3.95, 10, 5.5], door: [0, 10, 2.1] } as const;

/** How bright each group of lights is: rings, stage, bay, store, lounge, door. */
export type Lights = readonly [number, number, number, number, number, number];
const LIGHTS: Record<Spot, Lights> = {
  home: [0.8, 1, 0.25, 0.85, 0.85, 0],
  service: [0.45, 1.25, 0.1, 0.45, 0.45, 0],
  paint: [0.3, 1.35, 0.1, 0.35, 0.35, 0],
  glass: [0.55, 1.1, 0.1, 0.45, 0.45, 0],
  wheel: [0.35, 1.3, 0.1, 0.4, 0.4, 0],
  book: [0.7, 0.9, 0.3, 0.6, 0.6, 0],
  bay: [0.3, 0.3, 1, 0.5, 0.2, 0],
  club: [0.3, 0.3, 0, 0.3, 1.15, 0],
  cars: [1, 1, 0.1, 0.5, 0.5, 0],
  store: [0.3, 0.3, 0, 1.1, 0.3, 0],
  quiet: [0.5, 0.5, 0.2, 0.5, 0.5, 0],
  gate: [0.9, 0.6, 0.1, 0.5, 0.5, 0.6],
};
/** The hour the customer picked changes the light: cool morning, clear midday, amber evening. */
export type Hour = "morning" | "midday" | "evening";
export const hourOf = (time: string): Hour => { const h = Number(time.slice(0, 2)); return h < 12 ? "morning" : h < 17 ? "midday" : "evening"; };
const COOL = [0.8, 0.92, 1.1] as const, CLEAR = [0.9, 0.96, 1.02] as const, AMBER = [1.12, 0.74, 0.44] as const;
export const ringTint = (hour: Hour | null): readonly [number, number, number] => (hour === "morning" ? COOL : hour === "evening" ? AMBER : CLEAR);
const OFF: Lights = [0.05, 0.03, 0.05, 0.12, 0.12, 0];
/** `level` 0 is the hall at night, 1 its full light. */
export const lightsFor = (spot: Spot, level = 1): Lights => { const on = LIGHTS[spot]; return OFF.map((o, i) => o + ((on[i] ?? 0) - o) * level) as unknown as Lights; };

/** Half the width the camera sees, one metre away. A phone held upright sees the car from edge to edge; wider screens see more hall, never a bigger car. */
export const LENS = Math.tan((17.5 * Math.PI) / 180);
/** Pixels per metre, one metre away. */
export const reach = (width: number, height: number): number => Math.min(width, height * 0.62, 620) / 2 / LENS;

export type Dot = { x: number; y: number; /** Pixels per metre there. */ k: number; /** In front of the camera. */ on: boolean };
/** A point in the hall on a screen of that size. `lift` pixels the hall has been pushed up by scrolling. */
export function project(p: Pose, width: number, height: number, at: readonly [number, number, number], lift = 0): Dot {
  const dx = at[0] - p.x, dy = at[1] - p.y, c = Math.cos(p.turn), s = Math.sin(p.turn);
  const side = dx * c - dy * s, far = dx * s + dy * c, k = reach(width, height) / Math.max(0.05, far);
  return { x: width / 2 + side * k, y: height * p.eye - (at[2] - p.z) * k - lift, k, on: far > 0.3 };
}

/** The same camera for the graphics chip, column by column. */
export function matrix(p: Pose, width: number, height: number, lift = 0): Float32Array {
  const f = reach(width, height), sx = (2 * f) / width, sy = (2 * f) / height, up = 1 - 2 * (p.eye - lift / height), near = 0.2, end = 60;
  const c = Math.cos(p.turn), s = Math.sin(p.turn), side = [c, -s, 0, -(c * p.x - s * p.y)], far = [s, c, 0, -(s * p.x + c * p.y)], tall = [0, 0, 1, -p.z];
  const a = (end + near) / (end - near), b = (-2 * end * near) / (end - near), out = new Float32Array(16);
  for (let j = 0; j < 4; j++) { const fj = far[j] ?? 0; out.set([sx * (side[j] ?? 0), sy * (tall[j] ?? 0) + up * fj, a * fj + (j === 3 ? b : 0), fj], j * 4); }
  return out;
}

/** Every cut-out car is a 1200 x 900 picture with its wheels at 700; the car fills its width, about 4.7 metres of a three-quarter view. */
export const CAR = { metres: 4.75, ground: 700 / 900, ratio: 900 / 1200 } as const;

/** One value that follows another smoothly and never overshoots. `soft` is about how many seconds the move takes. */
export class Glide {
  v = 0;
  constructor(public at: number, public to = at, public soft = 0.3) {}
  step(dt: number): boolean {
    const w = 4 / this.soft, x = this.at - this.to, e = Math.exp(-w * dt), n = (this.v + w * x) * dt;
    this.at = this.to + (x + n) * e; this.v = (this.v - w * n) * e;
    if (Math.abs(this.at - this.to) < 0.0004 && Math.abs(this.v) < 0.001) { this.at = this.to; this.v = 0; return false; }
    return true;
  }
  jump(to: number): void { this.at = this.to = to; this.v = 0; }
}
