/**
 * Can this phone keep up with the live view? Told how long each picture took, it answers: go on, draw less sharply, or
 * stop and show the still picture. Buttons must never wait for the view behind them.
 */
export class Pace {
  private seen = 0;
  private usual = 0;
  private heavy = 0;
  constructor(private sharp = 2) {}
  /** `gap` is the time since the last picture, in milliseconds. */
  took(gap: number): "fine" | "softer" | "stop" {
    // The first pictures are slow on every phone, and after two seconds the app was simply not in view.
    if (++this.seen <= 6 || gap > 2000) { this.heavy = 0; return "fine"; }
    this.heavy = gap > 100 ? this.heavy + 1 : 0;
    if (this.heavy) return this.heavy < 6 ? "fine" : "stop";
    this.usual = this.usual * 0.9 + gap * 0.1;
    if (this.sharp > 0.75 && this.usual > 25) { this.sharp = Math.max(0.75, this.sharp * 0.78); this.usual = this.seen = 0; return "softer"; }
    return this.usual > 45 ? "stop" : "fine";
  }
  get sharpness(): number { return this.sharp; }
}

const KEY = "autodeck.world.still", WEEK = 7 * 24 * 3600_000;
/** A phone that could not keep up opens with the still picture for a week, then gets another try. */
export function rememberStill(now = Date.now()): void { try { localStorage.setItem(KEY, String(now)); } catch { /* no storage: it finds out again next time */ } }
export function needsStill(now = Date.now()): boolean { try { return now - Number(localStorage.getItem(KEY) ?? 0) < WEEK; } catch { return false; } }
