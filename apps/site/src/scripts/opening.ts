// The opening shot: one still photo, moved the way a film camera would. A headlight wakes, focus arrives a beat late,
// the camera eases back and never quite stops. Where a phone cannot draw it, the still photo stays.
import { calm, one } from "../lib/dom";
import { picture, program, texture, triangle, uniforms } from "../lib/shader";
import { openNow } from "../data/studio";

const now = openNow();
if (now) one("[data-open-now]")!.textContent = now.text;

// P: the photo. M: three small maps in one picture (how near each point is, how glossy, where the lamp shines).
// N: soft noise for the haze. D: the photo made tiny, for the out-of-focus start.
const FILM = `precision highp float;varying vec2 v;uniform sampler2D P,M,N,D;uniform vec2 fit,at,F,cam;uniform float t,lamp,zoom,glide,fade,mist,asp,soft,expo;
float m(vec2 p,float k){p=clamp(p,vec2(.002),vec2(.998));return texture2D(M,vec2(p.x,1.-(p.y+k)/3.)).r;}
float n(vec2 p){return texture2D(N,p).r*.55+texture2D(N,p*2.1+.37).r*.3+texture2D(N,p*4.3+.11).r*.15;}
void main(){vec2 u=vec2(v.x,1.-v.y);vec2 p=u*fit+at;p=F+(p-F)/zoom;
vec2 q=p;q=p-cam*(m(q,0.)-.55);q=p-cam*(m(q,0.)-.55);
vec2 r=q+vec2(1.,-.16)*glide*m(q,1.);
vec2 g=vec2(r.x,1.-r.y);vec3 c=texture2D(P,g).rgb*mix(1.-.9*m(q,2.),1.,lamp);
if(soft>.001){vec3 z=vec3(0.);float o=0.;for(int i=0;i<24;i++){float f=float(i),b=f*2.39996;vec2 h=vec2(cos(b)/asp,sin(b))*sqrt((f+.5)/24.)*soft*.036;vec3 x=texture2D(D,g+h).rgb*mix(1.-.9*m(q+h*vec2(1.,-1.),2.),1.,lamp);float y=.25+dot(x,x)*2.2;z+=x*y;o+=y;}c=mix(c,z/o,smoothstep(0.,.45,soft));}
c*=mix(.42,1.,lamp);
vec2 e=(p-F)*vec2(asp,1.);float k=length(e*vec2(.55,1.));
float w=n(p*vec2(asp,1.)*.16+vec2(-t*.0045,t*.002));
c+=vec3(.80,.88,.80)*lamp*mist*exp(-k*k*5.)*(.012+.085*smoothstep(.3,.75,w));
c*=expo;c=c*(1.+c*.12)/(1.+c*.14);
float s=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;
gl_FragColor=vec4((c+s/255.)*fade,1.);}`;
const CUE = 0.95, TALL = "(max-width: 799.9px), (max-aspect-ratio: 1/1)";
// Where to hold the crop, and the lamp itself, on each version of the photo.
const HOLD = { wide: { at: [1, 0.5], lamp: [0.751, 0.535] }, tall: { at: [0.5, 0], lamp: [0.519, 0.479] } } as const;

const ease = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));
/** A headlight wakes: strike, dip, settle. */
const wake = (s: number) => (s < 0 ? 0 : s < 0.07 ? (s / 0.07) * 0.8 : s < 0.16 ? 0.8 - ((s - 0.07) / 0.09) * 0.65 : s < 0.34 ? 0.15 : 0.15 + 0.85 * ease((s - 0.34) / 1.1));

function haze(): HTMLCanvasElement {
  const c = document.createElement("canvas"), s = (c.width = c.height = 64), g = c.getContext("2d")!, d = g.createImageData(s, s);
  let r = 7;
  const f = Array.from({ length: s * s }, () => (r = (r * 16807) % 2147483647) / 2147483647), at = (x: number, y: number) => f[(y & 63) * 64 + (x & 63)]!;
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    let v = 0;
    for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) v += at(x + i, y + j) * (3 - Math.abs(i)) * (3 - Math.abs(j));
    v = Math.min(255, Math.max(0, (v / 81 - 0.5) * 620 + 128));
    d.data.set([v, v, v, 255], (y * s + x) * 4);
  }
  g.putImageData(d, 0, 0);
  return c;
}
function tiny(img: HTMLImageElement): HTMLCanvasElement {
  let from: CanvasImageSource = img, w = img.naturalWidth, h = img.naturalHeight, c = document.createElement("canvas");
  while (w > 210) {
    w = Math.round(w / 2); h = Math.round(h / 2);
    c = document.createElement("canvas"); c.width = w; c.height = h;
    c.getContext("2d")!.drawImage(from, 0, 0, w, h);
    from = c;
  }
  return c;
}

function film(box: HTMLElement): void {
  const canvas = document.createElement("canvas"), gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" });
  if (!gl) return;
  const root = document.documentElement, tall = matchMedia(TALL), giveUp = () => { root.classList.remove("live"); canvas.remove(); };
  root.classList.add("live");
  // Whatever happens with the picture, the words come within three seconds.
  setTimeout(() => root.classList.add("lit"), 3200);
  type Shot = { photo: HTMLImageElement; map: HTMLImageElement; key: "wide" | "tall" };
  const shots: Partial<Record<Shot["key"], Shot>> = {};
  let u: ReturnType<typeof uniforms> = {}, shot: Shot | null = null, frame = 0, born = 0, last = 0, scale = 1, slow = 0, seen = true, held = false, odd = false, flash = -9000, px = 0, py = 0, cx = 0, cy = 0;
  const size = () => {
    const w = box.clientWidth, h = box.clientHeight, d = Math.min(devicePixelRatio || 1, 1.6) * scale, k = Math.min(1, 1920 / (w * d));
    canvas.width = Math.round(w * d * k); canvas.height = Math.round(h * d * k);
    gl.viewport(0, 0, canvas.width, canvas.height);
    if (!shot) return;
    const { at, lamp } = HOLD[shot.key], mine = shot.photo.naturalWidth / shot.photo.naturalHeight, theirs = w / h, fx = Math.min(1, theirs / mine), fy = Math.min(1, mine / theirs);
    gl.uniform2f(u.fit!, fx, fy); gl.uniform2f(u.at!, (1 - fx) * at[0], (1 - fy) * at[1]); gl.uniform2f(u.F!, lamp[0], lamp[1]); gl.uniform1f(u.asp!, mine);
  };
  const draw = (ts: number) => {
    frame = seen && !held && !document.hidden ? requestAnimationFrame(draw) : 0;
    const step = ts - last;
    last = ts;
    // A slow phone gets a smaller picture first, and a still one only if that does not help.
    if (step < 200 && ts - born > 1500) {
      slow = Math.max(0, slow + (step > 27 ? 1 : -0.5));
      if (slow > 24) { slow = 0; if (scale > 0.5) { scale *= 0.75; size(); } else if (ts - born > 9000) held = true; }
    }
    if (scrollY > 8 && (odd = !odd)) return;
    const s = (ts - born) / 1000, off = Math.min(1, Math.max(0, scrollY / box.clientHeight)), f = (ts - flash) / 1000;
    cx += (px - cx) * 0.035; cy += (py - cy) * 0.035;
    if (s > CUE + 0.28) root.classList.add("lit");
    let lamp = wake(s - CUE);
    if (f < 0.9) lamp *= f < 0.16 || (f > 0.34 && f < 0.5) ? 0.12 : 1;
    const x = Math.min(1, Math.max(0, (s - 0.5) / 6.4)), back = 1 - Math.pow(1 - x * x * (1.6 - 0.6 * x), 2.6), settled = ease((s - 3) / 5);
    const hx = Math.sin(s * 1.13) * 0.5 + Math.sin(s * 1.91 + 2) * 0.3 + Math.sin(s * 0.47), hy = Math.sin(s * 0.97 + 1) * 0.5 + Math.sin(s * 2.23) * 0.25 + Math.sin(s * 0.39 + 4);
    gl.uniform1f(u.t!, s); gl.uniform1f(u.lamp!, lamp); gl.uniform1f(u.zoom!, 1.82 - 0.77 * back + off * 0.3);
    gl.uniform1f(u.soft!, 1 - ease((s - CUE - 0.35) / 1.5)); gl.uniform1f(u.expo!, 1 + 0.42 * Math.exp(-Math.max(0, s - CUE - 0.7) * 1.5) * (s > CUE + 0.3 ? 1 : 0));
    gl.uniform2f(u.cam!, (1 - back) * 0.03 + settled * Math.sin((s - 3) * 0.24) * 0.024 + hx * 0.0011 + cx * 0.016, hy * 0.001 + settled * Math.sin((s - 3) * 0.17) * 0.007 + cy * 0.009);
    gl.uniform1f(u.glide!, 0.05 - 0.05 * back + settled * Math.sin((s - 3) * 0.21) * 0.042); gl.uniform1f(u.fade!, 1 - off * 0.55); gl.uniform1f(u.mist!, ease((s - CUE) / 3));
    triangle(gl);
  };
  const go = () => { if (!frame && !held && seen && shot && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(draw); } };
  const load = async () => {
    const key = tall.matches ? "tall" : "wide";
    try {
      const [photo, map] = await Promise.all([picture(`/pictures/real/open-${key}.webp`), picture(`/pictures/real/open-${key}-map.webp`)]);
      const next = (shots[key] ??= { photo, map, key }), first = !shot;
      if (first) {
        const p = program(gl, FILM);
        u = uniforms(gl, p, ["P", "M", "N", "D", "fit", "at", "F", "cam", "t", "lamp", "zoom", "glide", "fade", "mist", "asp", "soft", "expo"]);
        for (const [i, n] of ["P", "M", "N", "D"].entries()) gl.uniform1i(u[n]!, i);
        texture(gl, 2, haze(), { repeat: true, flip: true });
      }
      shot = next;
      texture(gl, 0, next.photo, { flip: true }); texture(gl, 1, next.map, { flip: true }); texture(gl, 3, tiny(next.photo), { flip: true });
      size();
      if (first) { one("picture", box)!.after(canvas); born = performance.now(); draw(born); requestAnimationFrame(() => canvas.classList.add("on")); } else go();
    } catch { if (!shot) giveUp(); }
  };
  new IntersectionObserver((l) => { seen = l[0]!.isIntersecting; go(); }).observe(box);
  document.addEventListener("visibilitychange", go);
  addEventListener("resize", () => { if (shot) size(); });
  tall.addEventListener("change", () => void load());
  canvas.addEventListener("webglcontextlost", giveUp);
  if (matchMedia("(hover: hover)").matches) box.addEventListener("pointermove", (e) => { const r = box.getBoundingClientRect(); px = 0.5 - e.clientX / r.width; py = 0.5 - e.clientY / r.height; });
  // Tap the car and it answers, like unlocking it.
  box.addEventListener("click", (e) => { if (!(e.target as Element).closest("a")) flash = performance.now(); });
  void load();
}
const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
if (!calm() && !saving) film(one("[data-open]")!);
