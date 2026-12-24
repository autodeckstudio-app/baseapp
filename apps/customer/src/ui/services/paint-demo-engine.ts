// The paint demo, web only: the same water or the same stones on both halves of one bonnet.
// It draws only while something moves and only while it is on screen.
import type { CarPaint } from "@autodeck/core";
import { DROP_HEIGHT, DROP_VERTEX, PAINT_SCENE, SCREEN_VERTEX, STONE } from "./paint-demo-shaders";

export type DemoMode = "water" | "stones";
export interface PaintDemoHandle { play: () => void; setMode: (m: DemoMode) => void; setPaint: (p: CarPaint) => void; stop: () => void }

/** Paint as light, in the drawing's own 0 to 1 range. */
const LIGHT: Record<CarPaint, readonly [number, number, number]> = {
  blue: [0.055, 0.17, 0.52], white: [0.7, 0.715, 0.73], red: [0.46, 0.022, 0.035], black: [0.035, 0.037, 0.043], silver: [0.42, 0.44, 0.47],
  grey: [0.12, 0.13, 0.15], orange: [0.62, 0.17, 0.02], gold: [0.45, 0.31, 0.12], green: [0.035, 0.14, 0.075], brown: [0.16, 0.085, 0.045],
};
const MOST = 1900;
interface Bead { x: number; y: number; r: number; s: number; vx: number; vy: number; l: number; w: number; tr: number; dead?: boolean }
interface Sheet { x: number; y: number; r: number; s: number; at: number; th: number; k: number; m: number; mk: number; wait: number; dry?: boolean; thin?: number }
interface Run { x: number; y: number; r: number; s: number; v: number; go: number; w: number; n: number; dead?: boolean }
interface Ghost { x: number; y: number; r: number; to: Bead; k: number }
interface Hit { x: number; y: number; r: number; covered: boolean; t: number }
interface Rock { x: number; y: number; r: number; t: number; z: number; w: number; covered: boolean; vx: number; vy: number }
interface Pour { t: number; d: number; q: number; n: number; x: number | null; y: number }

const between = (a: number, b: number) => a + Math.random() * (b - a);
const volume = (r: number) => r * r * r;
/** Radius at which a bead on coating lets go and rolls. */
const STICK = 5.6;

function program(g: WebGL2RenderingContext, vertex: string, fragment: string) {
  const p = g.createProgram()!;
  for (const [type, source] of [[g.VERTEX_SHADER, vertex], [g.FRAGMENT_SHADER, fragment]] as const) {
    const s = g.createShader(type)!;
    g.shaderSource(s, source); g.compileShader(s); g.attachShader(p, s);
  }
  ["q", "a", "b"].forEach((n, i) => g.bindAttribLocation(p, i, n));
  g.linkProgram(p);
  const at = (n: string) => g.getUniformLocation(p, n);
  return { p, ok: g.getProgramParameter(p, g.LINK_STATUS) === true, S: at("S"), C: at("C"), T: at("T"), M: at("M"), G: at("G"), Y: at("Y") };
}

/** Starts the demo on a canvas. Null when this phone cannot draw it; the page then shows a still. */
export function startPaintDemo(canvas: HTMLCanvasElement, opts: { paint: CarPaint; mode: DemoMode; calm: boolean; onPlayed: () => void }): PaintDemoHandle | null {
  const g = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "low-power" });
  if (!g || !(g.getExtension("EXT_color_buffer_float") || g.getExtension("EXT_color_buffer_half_float"))) return null;
  const drops = program(g, DROP_VERTEX, DROP_HEIGHT), scene = program(g, SCREEN_VERTEX, PAINT_SCENE), stone = program(g, DROP_VERTEX, STONE);
  if (!drops.ok || !scene.ok || !stone.ok) return null;
  const data = new Float32Array(8 * MOST);
  const va = g.createVertexArray();
  g.bindVertexArray(va);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
  g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
  const vb = g.createBuffer();
  g.bindBuffer(g.ARRAY_BUFFER, vb); g.bufferData(g.ARRAY_BUFFER, data.byteLength, g.DYNAMIC_DRAW);
  for (const i of [1, 2]) { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, 4, g.FLOAT, false, 32, (i - 1) * 16); g.vertexAttribDivisor(i, 1); }
  const tx = g.createTexture(), fb = g.createFramebuffer();

  let W = 0, H = 0, D = 1, scale = 1, t = 0, raf = 0, last = 0, acc = 0, seen = true, alive = true, first = true;
  let mode = opts.mode, paint = opts.paint;
  let beads: Bead[] = [], film: Sheet[] = [], runs: Run[] = [], ghosts: Ghost[] = [], hits: Hit[] = [], rocks: Rock[] = [], pour: Pour | null = null, rain = 0;

  const bead = (x: number, y: number, r: number, vy = 0) => beads.push({ x, y, r, s: r * 0.35, vx: 0, vy, l: 1, w: between(0, 9), tr: 0 });
  // Bare paint: water clings where it lands.
  const lay = (x: number, y: number, r: number) => {
    const b = film.find((f) => !f.dry && Math.hypot(f.x - x, f.y - y) < f.r * 0.72);
    if (b) { b.r = Math.min(13, Math.cbrt(volume(b.r) + volume(r) * 0.35)); b.at = t; b.th = t + between(1.4, 5); return; }
    if (film.length < 620) film.push({ x, y, r, s: r * 0.45, at: t, th: t + between(1.4, 5), k: 1, m: 0, mk: Math.random() < 0.34 ? between(0.45, 0.95) : 0, wait: between(0, 3) });
  };
  const patch = (x: number, y: number, r: number, vy = 0) => {
    if (vy <= 5 || Math.random() < 0.5) lay(x, y, r * 1.15);
    if (vy > 5 && Math.random() < 0.42) runs.push({ x, y, r: r * 0.95, s: r * 0.475, v: vy * 0.75, go: between(0.25, 1.2) * H, w: between(0, 9), n: 0 });
  };
  const both = (x: number, y: number, r: number, vy: number) => { bead(W / 2 + x, y, r, vy); patch(x, y, r * 1.15, vy); };

  const stepPour = (dt: number, h: number) => {
    if (pour) {
      pour.t += dt;
      const p = pour.t / pour.d;
      if (p >= 1) pour = null;
      else {
        pour.n += dt * pour.q * Math.sin(Math.PI * Math.min(1, p * 1.05 + 0.05));
        while (pour.n > 1) {
          pour.n--;
          const x = pour.x === null ? between(6, h - 6) : Math.min(h - 5, Math.max(5, pour.x + between(-24, 24)));
          both(x, pour.x === null ? between(-12, -4) : Math.max(4, pour.y + between(-18, 18)), between(3.6, 8.4), pour.x === null ? between(70, 150) : between(10, 60));
        }
      }
    }
    if (rain > 0) { rain -= dt; if (Math.random() < dt * 15 * Math.min(1, rain / 4)) both(between(5, h - 5), between(6, H - 4), between(1.5, 3.5), 0); }
  };
  // Coating: tight beads. Heavy ones let go, collect others on the way down and leave.
  const stepBeads = (dt: number, h: number) => {
    for (const d of beads) {
      d.s += (d.r - d.s) * Math.min(1, dt * 14);
      const pull = d.r - STICK + Math.min(2, Math.max(0, d.vy) * 0.02), goal = pull > 0 ? 26 + pull * 62 : 0;
      d.vy += (goal - d.vy) * Math.min(1, dt * (goal > d.vy ? 3.2 : 5.5));
      if (d.vy > 1) {
        d.x += Math.sin(d.y * 0.05 + d.w) * d.vy * 0.1 * dt + d.vx * dt; d.y += d.vy * dt; d.tr += d.vy * dt;
        if (d.tr > between(26, 70)) { d.tr = 0; if (beads.length < 420 && d.r > 4) beads.push({ x: d.x + between(-1.5, 1.5), y: d.y - d.r * 1.4, r: between(0.7, 1.7), s: 0.4, vx: 0, vy: 0, l: 1, w: between(0, 9), tr: 0 }); }
      }
      d.vx *= 1 - Math.min(1, dt * 6);
      d.l += (1 + Math.min(0.42, d.vy * 0.0026) - d.l) * Math.min(1, dt * 8);
      d.x = Math.min(W - d.r * 0.4, Math.max(h + d.r * 0.75 + 1, d.x));
    }
    beads.sort((a, b) => a.y - b.y);
    for (let i = 0; i < beads.length; i++) {
      const a = beads[i]!;
      if (a.dead) continue;
      for (let j = i + 1; j < beads.length; j++) {
        const b = beads[j]!;
        if (b.y - a.y > 26) break;
        if (b.dead) continue;
        const dx = b.x - a.x, dy = b.y - a.y, m = (a.r + b.r) * 0.86;
        if (dx * dx + dy * dy >= m * m) continue;
        const A = a.r >= b.r ? a : b, B = A === a ? b : a, va_ = volume(A.r), vb_ = volume(B.r), v = va_ + vb_, q = vb_ / v;
        A.x += (B.x - A.x) * q; A.y += (B.y - A.y) * q; A.vy = (A.vy * va_ + B.vy * vb_) / v; A.r = Math.min(13.5, Math.cbrt(v)); B.dead = true;
        ghosts.push({ x: B.x, y: B.y, r: B.r, to: A, k: 1 });
        if (B === a) break;
      }
    }
    beads = beads.filter((d) => !d.dead && d.y < H + 22);
    for (const q of ghosts) { q.k -= dt * 7; q.x += (q.to.x - q.x) * Math.min(1, dt * 13); q.y += (q.to.y - q.y) * Math.min(1, dt * 13); }
    ghosts = ghosts.filter((q) => q.k > 0);
  };
  // Bare paint: water spreads flat, clings, creeps, then dries from the edge in.
  const stepSheet = (dt: number, h: number) => {
    for (const q of runs) {
      const go = q.go > 0 ? 34 + q.r * 7 : 0;
      q.v += (go - q.v) * Math.min(1, dt * 2.4);
      const d = q.v * dt;
      q.y += d; q.go -= d; q.x = Math.min(h - 4, Math.max(4, q.x + Math.sin(q.y * 0.045 + q.w) * d * 0.42)); q.n += d;
      q.s += (q.r - q.s) * Math.min(1, dt * 6);
      if (q.n > 7) { q.n = 0; lay(q.x + between(-1.5, 1.5), q.y - q.r * 0.4, q.r * between(0.72, 1.02)); }
      if (q.v < 3 && q.go <= 0) { lay(q.x, q.y, q.r); q.dead = true; }
    }
    runs = runs.filter((q) => !q.dead && q.y < H + 20);
    for (const f of film) {
      f.s += (f.r - f.s) * Math.min(1, dt * 3.5);
      if (!f.dry && t > f.th && f.r > 4.5 && f.th > 0) { f.thin ??= between(0.45, 1.05); f.r -= dt * f.r * 0.42 * (1 - f.thin); f.y += dt * 1.1; }
      if (!pour && rain <= 1.5 && t - f.at > 4.2 + f.wait) { f.dry = true; f.k = Math.max(0, f.k - dt * (0.14 + 0.7 / f.r)); f.m = 1 - f.k; }
    }
    film = film.filter((f) => f.y < H + 26);
  };
  const throwStones = (x0: number | null, y0: number) => {
    const h = W / 2;
    for (let i = 0; i < 7; i++) {
      const x = x0 === null ? between(16, h - 16) : Math.min(h - 9, Math.max(9, x0 + between(-30, 30))), y = x0 === null ? between(40, H - 16) : Math.min(H - 8, Math.max(10, y0 + between(-26, 26)));
      const r = between(3.4, 6.2), wait = between(0, 0.55), z = between(0, 9), w = between(-9, 9);
      for (const covered of [false, true]) rocks.push({ x: x + (covered ? h : 0), y, r, t: -wait, z, w, covered, vx: between(-50, 50), vy: between(-60, -20) });
    }
  };
  const stepStones = (dt: number) => {
    for (const k of rocks) {
      const before = k.t;
      k.t += dt;
      if (before < 0.26 && k.t >= 0.26) {
        hits.push({ x: k.x, y: k.y, r: k.r * between(0.85, 1.3), covered: k.covered, t: 0 });
        if (!k.covered) for (let i = 0; i < 2; i++) hits.push({ x: k.x + between(-7, 7), y: k.y + between(-7, 7), r: between(1.2, 2), covered: false, t: 0 });
      }
    }
    rocks = rocks.filter((k) => k.t < 1.3);
    for (const q of hits) q.t += dt;
    hits = hits.filter((q) => !q.covered || q.t < 2.6).slice(-150);
  };

  let n = 0;
  const put = (x: number, y: number, r: number, l: number, a: number, b: number, e: number, f: number) => { if (n < MOST) data.set([x, y, r, l, a, b, e, f], n++ * 8); };
  const flush = (P: typeof drops, w: number, h: number, y: number) => {
    g.useProgram(P.p); g.uniform1f(P.Y, y); g.uniform2f(P.S, W, H); g.viewport(0, 0, w, h);
    g.bindBuffer(g.ARRAY_BUFFER, vb); g.bufferSubData(g.ARRAY_BUFFER, 0, data.subarray(0, n * 8));
    if (n) g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, n);
  };
  const drawStones = () => {
    n = 0;
    for (const k of rocks) {
      if (k.t < 0) continue;
      const i = 0.26, falling = k.t < i, p = falling ? k.t / i : k.t - i, z = falling ? 1 + (1 - p) * (1 - p) * 7 : 1 + p * 1.6;
      const x = falling ? k.x : k.x + k.vx * p, y = falling ? k.y - (1 - p) * 46 : k.y + k.vy * p + 520 * p * p;
      put(x + (z - 1) * 5, y + (z - 1) * 9 + 2, k.r * (0.8 + z * 0.35), 1, k.z, k.w * k.t, falling ? p * p : Math.max(0, 1 - p * 4), 1);
      put(x, y, k.r * z, 1, k.z, k.w * k.t, falling ? 0.08 + (1 - p) * 0.7 : 0.1, 0);
    }
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); flush(stone, canvas.width, canvas.height, 1);
  };
  const draw = () => {
    if (!W || !alive || g.isContextLost()) return;
    const fw = Math.round(W * scale), fh = Math.round(H * scale);
    n = 0;
    let cut = 0;
    if (mode === "water") {
      for (const f of film) {
        const r = f.s * 1.32;
        if (f.k > 0.02) { const k = Math.sqrt(f.k); put(f.x, f.y, r * (0.35 + 0.65 * k), 1.02, 1, r, 0, 0); }
        if (f.mk && f.m) put(f.x, f.y, f.s * f.mk, 1.05, 0, 0, 1, f.m);
      }
      for (const q of runs) put(q.x, q.y, q.s * 1.25, 1.35, 1, q.r, 0, 0);
      cut = n;
      for (const d of beads) put(d.x, d.y, d.s, d.l, 1, d.s, 0, 0);
      for (const q of ghosts) put(q.x, q.y, q.r * Math.sqrt(q.k), 1, q.k, q.r * q.k, 0, 0);
    } else for (const q of hits) {
      if (q.covered) put(q.x, q.y, q.r * 2.1, 1, q.t < 0.08 ? q.t / 0.08 : Math.pow(Math.max(0, 1 - (q.t - 0.08) / 2.5), 2), 0, 0, 0);
      else put(q.x, q.y, q.r, 1, 1, 0, 0, 0);
    }
    g.bindVertexArray(va); g.bindFramebuffer(g.FRAMEBUFFER, fb); g.clearColor(0, 0, 0, 0); g.viewport(0, 0, fw, fh); g.clear(g.COLOR_BUFFER_BIT);
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE);
    if (cut) {
      // Each half keeps its own water.
      const all = n, mid = Math.round(fw / 2);
      g.enable(g.SCISSOR_TEST); n = cut; g.scissor(0, 0, mid, fh); flush(drops, fw, fh, -1);
      g.scissor(mid, 0, fw - mid, fh); data.copyWithin(0, cut * 8, all * 8); n = all - cut; flush(drops, fw, fh, -1); g.disable(g.SCISSOR_TEST);
    } else flush(drops, fw, fh, -1);
    g.bindFramebuffer(g.FRAMEBUFFER, null); g.disable(g.BLEND);
    g.useProgram(scene.p); g.viewport(0, 0, canvas.width, canvas.height); g.uniform2f(scene.S, W, H); g.uniform3fv(scene.C, [...LIGHT[paint]]);
    g.uniform1f(scene.T, t % 600); g.uniform1f(scene.M, mode === "water" ? 0 : 1); g.uniform1f(scene.G, D); g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    if (rocks.length) drawStones();
  };
  const step = (dt: number) => { t += dt; if (mode === "water") { const h = W / 2; stepPour(dt, h); stepBeads(dt, h); stepSheet(dt, h); } else stepStones(dt); };
  const busy = () => (mode === "water" ? !!(pour || rain > 0 || ghosts.length || runs.length || beads.some((d) => d.vy > 1) || film.some((f) => f.k > 0)) : !!(rocks.length || hits.some((q) => q.covered)));
  const tick = (now: number) => {
    raf = 0;
    if (!alive) return;
    acc += Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    while (acc > 1 / 60) { step(1 / 60); acc -= 1 / 60; }
    draw();
    if (seen && busy()) raf = requestAnimationFrame(tick);
  };
  const wake = () => { if (!raf && seen && alive) { last = performance.now(); acc = 0; raf = requestAnimationFrame(tick); } };
  const play = (x: number | null = null, y = 0) => {
    if (!W) return;
    first = false;
    if (mode === "water") {
      film = x === null ? [] : film.filter((f) => !f.dry);
      pour = x === null ? { t: 0, d: 2.6, q: 62, n: 0, x: null, y: 0 } : { t: 0, d: 0.7, q: 46, n: 0, x, y };
      rain = Math.max(rain, x === null ? 9 : 2.5);
    } else { if (x === null) hits = []; throwStones(x, y); }
    opts.onPlayed();
    // Less motion: show the result, not the way there.
    if (opts.calm) { for (let i = 0; i < (mode === "water" ? 540 : 180); i++) step(1 / 60); draw(); } else wake();
  };
  const size = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !alive) return;
    D = Math.min(window.devicePixelRatio || 1, 2); W = w; H = h; canvas.width = Math.round(W * D); canvas.height = Math.round(H * D); scale = D >= 2 ? 1.4 : Math.min(1, D / 1.5);
    g.bindTexture(g.TEXTURE_2D, tx);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, Math.round(W * scale), Math.round(H * scale), 0, g.RGBA, g.HALF_FLOAT, null);
    for (const [a, b] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]] as const) g.texParameteri(g.TEXTURE_2D, a, b);
    g.bindFramebuffer(g.FRAMEBUFFER, fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, tx, 0);
    draw();
  };
  const press = (e: MouseEvent) => {
    const b = canvas.getBoundingClientRect(), x = ((e.clientX - b.left) * W) / b.width;
    play(x > W / 2 ? x - W / 2 : x, ((e.clientY - b.top) * H) / b.height);
  };
  canvas.addEventListener("click", press);
  const resized = new ResizeObserver(size);
  resized.observe(canvas);
  const watched = new IntersectionObserver((E) => {
    const e = E[E.length - 1];
    if (!e || !alive) return;
    seen = e.isIntersecting;
    if (!seen) return;
    if (first && e.intersectionRatio > 0.6) play(); else if (busy()) wake();
  }, { threshold: [0, 0.65] });
  watched.observe(canvas);

  return {
    play: () => play(),
    setMode: (m) => { if (m === mode) return; mode = m; film = []; runs = []; beads = []; ghosts = []; hits = []; rocks = []; pour = null; rain = 0; draw(); },
    setPaint: (p) => { if (p === paint) return; paint = p; draw(); },
    stop: () => {
      alive = false; cancelAnimationFrame(raf); canvas.removeEventListener("click", press); resized.disconnect(); watched.disconnect();
      g.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
