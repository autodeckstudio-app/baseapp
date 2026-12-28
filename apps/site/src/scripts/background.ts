// One live surface behind every page: soft folds of colour, like light moving over car paint. Drawn very small and
// stretched, so it costs almost nothing. Parts of the page name their tone with data-tone; it blends as you scroll.
import { siteTones, type SiteTone } from "../../../../packages/ui/src/tokens/site";
import { all, calm } from "../lib/dom";
import { program, triangle, uniforms } from "../lib/shader";

const FOLDS = `precision highp float;varying vec2 v;uniform float t,y;uniform vec2 r;uniform vec3 a,b,c;
void main(){vec2 p=(v-.5)*r;p.y-=y;
p.x+=.42*sin(1.5*p.y+t*.9+.6);p.y+=.30*cos(1.7*p.x-t*.7+2.);
p.x+=.20*sin(3.1*p.y-t*.6+4.);p.y+=.13*cos(3.4*p.x+t*.5+1.);
float f=.5+.5*sin(p.x*2.1+p.y*1.5+t*.35),g=.5+.5*sin(p.y*3.-p.x*1.3-t*.3+2.);
vec3 o=mix(a,b,smoothstep(.05,.9,f));o=mix(o,c,smoothstep(.45,1.,g)*smoothstep(.35,1.,f)*.8);
float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;gl_FragColor=vec4(o+n/255.,1.);}`;

type Colours = number[];
const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const tone = (name: string | undefined): Colours => siteTones[(name ?? "graphite") as SiteTone].flatMap(rgb);
const mix = (a: Colours, b: Colours, k: number): Colours => a.map((x, i) => x + (b[i]! - x) * k);
const parts = all("main [data-tone]");

/** The colours this place on the page asks for: the part in the middle of the screen, or a blend between two. */
function wanted(): Colours {
  const h = innerHeight, middle = h / 2;
  if (parts.length < 2) {
    const [a, b] = (document.body.dataset.tones ?? "graphite steel").split(" "), run = document.documentElement.scrollHeight - h;
    return mix(tone(a), tone(b), run > 200 ? Math.min(1, scrollY / run) : 0);
  }
  let before: { end: number; name: string | undefined } | null = null;
  for (const p of parts) {
    const r = p.getBoundingClientRect(), inset = Math.min(r.height, h) * 0.42, start = r.top + inset, end = r.bottom - inset;
    if (middle < start) return before ? mix(tone(before.name), tone(p.dataset.tone), Math.min(1, Math.max(0, (middle - before.end) / Math.max(1, start - before.end)))) : tone(p.dataset.tone);
    if (middle <= end) return tone(p.dataset.tone);
    before = { end, name: p.dataset.tone };
  }
  return tone(before?.name);
}

const canvas = document.createElement("canvas");
canvas.id = "live";
canvas.setAttribute("aria-hidden", "true");
const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
if (gl) {
  const p = program(gl, FOLDS), u = uniforms(gl, p, ["t", "y", "r", "a", "b", "c"]);
  let now = wanted(), frame = 0, last = 0, time = 8, awake = 0, odd = false, tired = 0;
  const paint = () => {
    gl.uniform1f(u.t!, time); gl.uniform1f(u.y!, scrollY * 0.00022);
    gl.uniform3fv(u.a!, now.slice(0, 3)); gl.uniform3fv(u.b!, now.slice(3, 6)); gl.uniform3fv(u.c!, now.slice(6));
    triangle(gl);
  };
  const size = () => {
    const w = innerWidth, h = innerHeight, k = Math.min(1, 620 / Math.max(w, h)), s = Math.max(0.75, Math.min(1.7, w / h));
    canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u.r!, s, (s * h) / w);
    paint();
  };
  const loop = (ts: number) => {
    frame = 0;
    if ((odd = !odd)) {
      const d = Math.min(60, ts - last) / 1000, to = wanted(), rest = Math.min(1, Math.max(0, (awake - ts) / 6000));
      last = ts;
      // A phone that struggles keeps the colours and drops the drift.
      tired = Math.max(0, tired + (d > 0.05 ? 1 : -0.34));
      const drift = !calm() && tired < 20 && rest > 0;
      if (drift) time += d * 0.16 * rest;
      now = mix(now, to, calm() ? 1 : 1 - Math.exp(-d * 3.2));
      paint();
      if (!drift && !now.some((x, i) => Math.abs(x - to[i]!) > 0.002)) return;
    }
    frame = requestAnimationFrame(loop);
  };
  const wake = () => {
    awake = performance.now() + 40000;
    if (!frame && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(loop); }
  };
  document.body.prepend(canvas);
  size();
  wake();
  for (const e of ["scroll", "pointermove"] as const) addEventListener(e, wake, { passive: true });
  addEventListener("resize", () => { size(); wake(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) { cancelAnimationFrame(frame); frame = 0; } else wake(); });
  canvas.addEventListener("webglcontextlost", () => canvas.remove());
}
