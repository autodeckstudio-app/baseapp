// Draws the studio world (see world-space.ts) and moves through it. The hall is a small 3D model with its light already
// painted into two pictures, one channel for each group of lamps, so a mid-range phone can turn every lamp up and down
// and still has almost nothing to work out. The customer's car is a cut-out photo standing in it. Nothing is drawn while
// nothing moves. A phone that cannot draw 3D, or asks for less motion or less data, gets one still picture of the hall.
import { Pace, rememberStill } from "./world-pace";
import { CAR, Glide, PARKING, POSES, lightsFor, matrix, project, ringTint, type Hour, type Lights, type Parking, type Pose, type Spot } from "./world-space";

export type Scene = {
  spot: Spot;
  /** Where the car stands. */ park: Parking;
  /** 0 the lights are off, 1 all on. */ light?: number;
  hour?: Hour | null;
  /** 0 to 1: how far the work has come; the arch of light in the bay stands there. */ reached?: number;
  /** 0 to 1: how much the hall steps back behind words. */ dim?: number;
};
export type CarPicture = { src: string; /** From the left (-1) or the right (1); otherwise it is simply there. */ from?: -1 | 1 | 0 };
export type World = {
  go(next: Partial<Scene>): void;
  car(next: CarPicture | null): void;
  /** Pushed up by a page that scrolls. */ lift(pixels: number): void;
  /** Something laid over the hall at a fixed place in it. Returns how to take it away. */ pin(el: HTMLElement, at: readonly [number, number, number] | "car", scroll?: () => number): () => void;
  /** The court and the car come out of the mist. Resolves when all is clear. */ enter(full: boolean): Promise<void>;
  /** A band of light runs along the car. */ sweep(): void;
  stop(): void;
};

const HALL = `attribute vec3 p;attribute vec2 u;attribute vec4 c;uniform mat4 m;uniform float flip,open,arch;varying vec2 v;varying vec4 k;varying vec3 w;
void main(){float q=floor(c.a*255.+.5),part=floor(q/16.);vec3 a=p*.001;if(part>2.5)a.y+=arch;else if(part>1.5)a.x+=open;else if(part>.5)a.x-=open;
w=a;v=u;k=vec4(c.rgb*c.rgb,q-part*16.);gl_Position=m*vec4(a.x,a.y,a.z*flip,1.);}`;
const TONE = `precision highp float;
vec3 tone(vec3 x){x*=.52;x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);return pow(clamp(x,0.,1.),vec3(.4545));}
float grain(vec2 q){return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453)-.5;}`;
const PAINT = `${TONE}varying vec2 v;varying vec4 k;varying vec3 w;uniform sampler2D ta,tb,mir;uniform vec3 g[6];uniform vec3 eye;uniform vec2 px;uniform float flip,line;
vec3 glow(float i){return i<1.5?g[0]:i<2.5?g[1]:i<3.5?g[2]:i<4.5?g[3]:i<5.5?g[4]:g[5];}
// Far things and the ground near the eye dissolve into the page, so words always stand on a calm, clean surface.
float here(){float far=length(w-eye),low=line-gl_FragCoord.y/px.y;return flip<0.?1.:(1.-smoothstep(26.,46.,far)*.94)*(1.-smoothstep(.1,.24,low));}
void main(){if(flip<0.&&w.z<.02)discard;float h=here();
if(k.a>.5){vec3 e=k.a>6.5?k.rgb*g[0]*1.25:glow(k.a)*(k.a>5.5?1.3:3.2);e=flip<0.?e:tone(e);gl_FragColor=vec4(e*h,h);return;}
vec3 a=texture2D(ta,v).rgb,b=texture2D(tb,v).rgb;a*=a;b*=b;
vec3 l=a.r*2.2*g[0]+a.g*.4*g[1]+a.b*2.4*g[2]+b.r*2.*g[3]+b.g*2.*g[4]+b.b*3.*g[5];vec3 c=k.rgb*l*1.5;
if(flip>0.&&w.z<.03){vec2 s=gl_FragCoord.xy/px;float d=length(w-eye),r=.003+.016*clamp(1.-d/16.,0.,1.),q=1.2+2.3*clamp(1.-d/15.,0.,1.);
vec3 f=texture2D(mir,s,q).rgb*.34+(texture2D(mir,s+vec2(r*.4,r),q).rgb+texture2D(mir,s-vec2(r*.4,r),q).rgb)*.21+(texture2D(mir,s+vec2(-r*.5,2.3*r),q).rgb+texture2D(mir,s-vec2(-r*.5,2.3*r),q).rgb)*.12;
float n=1.-abs(normalize(w-eye).z);c=mix(c,f,.1+.5*n*n*n*n*n);}
c=flip<0.?c:tone(c)+grain(gl_FragCoord.xy)/255.;gl_FragColor=vec4(c*h,h);}`;
// The soft bloom round each line of light: a band as wide as the glow, always turned to the eye.
const BLOOM = `attribute vec3 a,b;attribute vec4 s;uniform mat4 m;uniform vec2 px;uniform float size,arch;varying vec2 v;varying float i;
void main(){vec3 o=vec3(0.,s.w>2.5?arch:0.,0.);vec4 p=m*vec4(a+o,1.),q=m*vec4(b+o,1.);float n=.25;
if(p.w<n&&q.w<n){gl_Position=vec4(2.,2.,2.,1.);return;}if(p.w<n)p=mix(q,p,(q.w-n)/(q.w-p.w));if(q.w<n)q=mix(p,q,(p.w-n)/(p.w-q.w));
vec2 d=(q.xy/q.w-p.xy/p.w)*px;float l=length(d);d=l>.5?d/l:vec2(1.,0.);vec4 e=s.x<0.?p:q;float r=size/e.w;
e.xy+=(d*(s.x<0.?-1.:1.)+vec2(-d.y,d.x)*s.y)*r*2./px*e.w;v=vec2((s.x<0.?-r:l*.5+r),s.y);v.x=s.x;i=s.z;gl_Position=e;}`;
const HAZE = `${TONE}varying vec2 v;varying float i;uniform vec3 g[6];void main(){vec3 c=i<.5?g[0]:i<1.5?g[1]:i<2.5?g[2]:i<3.5?g[3]:i<4.5?g[4]:g[5];float d=abs(v.y),f=exp(-d*d*9.)*.55+exp(-d*d*90.)*.5;f*=1.-smoothstep(.9,1.,d);gl_FragColor=vec4(c*f*.1,0.);}`;

const picture = (src: string) => new Promise<HTMLImageElement>((ok, no) => {
  const i = new Image(); i.decoding = "async"; i.onerror = () => no(new Error(src)); i.onload = () => { i.decode().then(() => ok(i), () => ok(i)); }; i.src = src;
});
type Draw = (camera: Float32Array, eye: Pose, lights: number[], open: number, arch: number, glow: number) => void;

/** The graphics part alone. Null-safe for the caller: it throws when this phone cannot do it. */
function painter(gl: WebGLRenderingContext, bytes: ArrayBuffer, pics: HTMLImageElement[], size: () => [number, number]): Draw {
  const [verts = 0, faces = 0, lines = 0] = new Uint32Array(bytes, 0, 4), from = 16 + verts * 16, tail = from + faces * 2, at = tail + (tail % 4);
  const program = (a: string, b: string, names: string[]) => {
    const p = gl.createProgram();
    for (const [kind, code] of [[gl.VERTEX_SHADER, a], [gl.FRAGMENT_SHADER, b]] as const) { const s = gl.createShader(kind); if (!s) throw new Error("shader"); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(p, s); }
    names.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link");
    return p;
  };
  const buffer = (kind: number, data: ArrayBufferView) => { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, data, gl.STATIC_DRAW); return b; };
  const hall = program(HALL, PAINT, ["p", "u", "c"]), bloom = program(BLOOM, HAZE, ["a", "b", "s"]);
  const model = buffer(gl.ARRAY_BUFFER, new Uint8Array(bytes, 16, verts * 16)), order = buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(bytes, from, faces));
  const src = new Float32Array(bytes, at, lines * 8), glow = new Float32Array(lines * 40), fans = new Uint16Array(lines * 6);
  for (let i = 0; i < lines; i++) {
    const l = src.subarray(i * 8, i * 8 + 8);
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([x = 0, y = 0], j) => glow.set([...l.subarray(0, 6), x, y, l[6] ?? 0, l[7] ?? 0], (i * 4 + j) * 10));
    fans.set([0, 1, 2, 2, 1, 3].map((n) => i * 4 + n), i * 6);
  }
  const bands = buffer(gl.ARRAY_BUFFER, glow), fan = buffer(gl.ELEMENT_ARRAY_BUFFER, fans);
  const tex = (img: HTMLImageElement | null, w = 0, h = 0) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (img) { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img); }
    else { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
    return t;
  };
  const MW = 256, MH = 512, light = pics.map((p) => tex(p)), mirror = tex(null, MW, MH), frame = gl.createFramebuffer(), depth = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, MW, MH);
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, mirror, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  for (let i = 0; i < 3; i++) gl.enableVertexAttribArray(i);
  const at1 = (n: string) => gl.getUniformLocation(hall, n), at2 = (n: string) => gl.getUniformLocation(bloom, n);
  const h = { m: at1("m"), flip: at1("flip"), open: at1("open"), arch: at1("arch"), ta: at1("ta"), tb: at1("tb"), mir: at1("mir"), g: at1("g"), eye: at1("eye"), px: at1("px"), line: at1("line") }, b = { m: at2("m"), px: at2("px"), size: at2("size"), arch: at2("arch"), g: at2("g") };
  gl.useProgram(hall); gl.uniform1i(h.ta, 0); gl.uniform1i(h.tb, 1); gl.uniform1i(h.mir, 2);
  light.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
  if (gl.getError() !== gl.NO_ERROR) throw new Error("graphics");
  return (camera, eye, lights, open, arch, bright) => {
    const [w, t] = size(), line = 1 - eye.eye;
    gl.useProgram(hall); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true); gl.clearColor(0.72, 0.8, 0.9, 1); gl.uniform1f(h.line, line);
    gl.bindBuffer(gl.ARRAY_BUFFER, model); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
    gl.vertexAttribPointer(0, 3, gl.SHORT, false, 16, 0); gl.vertexAttribPointer(1, 2, gl.UNSIGNED_SHORT, true, 16, 6); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 16, 10);
    gl.uniformMatrix4fv(h.m, false, camera); gl.uniform1f(h.open, open); gl.uniform1f(h.arch, arch); gl.uniform3fv(h.g, lights); gl.uniform3f(h.eye, eye.x, eye.y, eye.z); gl.uniform2f(h.px, w, t);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.viewport(0, 0, MW, MH); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.uniform1f(h.flip, -1); gl.drawElements(gl.TRIANGLES, faces, gl.UNSIGNED_SHORT, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, mirror); gl.generateMipmap(gl.TEXTURE_2D);
    gl.viewport(0, 0, w, t); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.uniform1f(h.flip, 1); gl.drawElements(gl.TRIANGLES, faces, gl.UNSIGNED_SHORT, 0);
    gl.useProgram(bloom); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    gl.bindBuffer(gl.ARRAY_BUFFER, bands); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, fan);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 40, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 40, 12); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 40, 24);
    gl.uniformMatrix4fv(b.m, false, camera); gl.uniform2f(b.px, w, t); gl.uniform1f(b.size, bright); gl.uniform1f(b.arch, arch); gl.uniform3fv(b.g, lights);
    gl.drawElements(gl.TRIANGLES, lines * 6, gl.UNSIGNED_SHORT, 0);
  };
}

/** How bright the car itself is. */
const litOf = (s: Scene): number => 0.86 + 0.22 * (s.light ?? 1);
const WARM = [1, 0.8, 0.58], LOUNGE = [1, 0.76, 0.52], DAY = [1, 0.95, 0.88], KEY = [0.92, 0.96, 1];
const wait = (ms: number) => new Promise<void>((ok) => { setTimeout(ok, ms); });

export function openWorld(box: HTMLElement, still: boolean, signal: AbortSignal): World {
  const first = POSES.home, cam = { x: new Glide(first.x, first.x, 0.95), y: new Glide(first.y, first.y, 0.95), z: new Glide(first.z, first.z, 0.95), eye: new Glide(first.eye, first.eye, 0.95), turn: new Glide(0, 0, 0.95) };
  const lamps = lightsFor("home", 0).map((v) => new Glide(v, v, 0.7)), dim = new Glide(0, 0, 0.45), up = new Glide(0, 0, 0.12), arch = new Glide(-1.9, -1.9, 1.2), door = new Glide(0, 0, 1.3);
  const look = [new Glide(0, 0, 0.8), new Glide(0, 0, 0.8)] as const, tint = ringTint(null).map((v) => new Glide(v, v, 1.1));
  let scene: Scene = { spot: "home", park: "stage", light: 0 }, draw: Draw | null = null, raf = 0, last = 0, awake = 0, W = 0, H = 0, lost = false;
  const pace = new Pace();
  const el = (cls: string, tag = "div") => { const e = document.createElement(tag); e.className = cls; return e; };
  const canvas = el("wd-air", "canvas") as HTMLCanvasElement, cars = el("wd-cars"), shade = el("wd-shade");
  box.append(canvas, cars, shade);

  // The car: one picture, one band of light over it. Moved by the same camera as the hall.
  type Standing = { box: HTMLElement; x: Glide; y: Glide; gone: boolean; lit: Glide };
  let now: Standing | null = null; const all = new Set<Standing>(), pins = new Set<{ el: HTMLElement; at: readonly [number, number, number] | "car"; scroll: (() => number) | undefined }>();
  const size = () => {
    W = box.clientWidth; H = box.clientHeight; const r = Math.min(devicePixelRatio || 1, pace.sharpness);
    // The still picture was taken where the car is 620 wide; it grows and shrinks with the car.
    const k = Math.min(W, H * 0.62, 620) / 620; if (still) box.style.backgroundSize = `${1600 * k}px ${1240 * k}px`; if (still) box.style.backgroundPosition = `50% ${POSES.home.eye * (H - 1240 * k)}px`;
    canvas.width = Math.max(1, Math.round(W * r)); canvas.height = Math.max(1, Math.round(H * r));
  };
  const wake = () => { awake = performance.now(); if (!raf && !document.hidden && !signal.aborted) { last = awake; raf = requestAnimationFrame(frame); } };
  const pose = (): Pose => ({ x: cam.x.at + look[0].at * 0.16, y: cam.y.at, z: cam.z.at - look[1].at * 0.06, eye: cam.eye.at, turn: cam.turn.at });
  const place = (p: Pose) => {
    for (const s of all) {
      const d = project(p, W, H, [s.x.at, s.y.at, 0.07], up.at), w = CAR.metres * d.k, k = w / 400;
      s.box.style.transform = `translate3d(${(d.x - 200 * k).toFixed(2)}px,${(d.y - 400 * CAR.ratio * CAR.ground * k).toFixed(2)}px,0) scale(${k.toFixed(4)})`;
      // Walking past a flat photo gives it away, so the car steps out of the way before the eye comes close.
      s.box.style.setProperty("--near", Math.max(0, Math.min(1, (Math.hypot(s.x.at - p.x, s.y.at - p.y) - 7) / 1.6)).toFixed(2));
      s.box.style.visibility = d.on && d.x + w > -40 && d.x - w < W + 40 ? "visible" : "hidden";
    }
    for (const q of pins) {
      const d = project(p, W, H, q.at === "car" ? [now?.x.at ?? 0, now?.y.at ?? 0, 0.9] : q.at, up.at);
      q.el.style.transform = `translate3d(${d.x.toFixed(1)}px,${(d.y + (q.scroll?.() ?? 0)).toFixed(1)}px,0)`;
      const seenIt = d.on && d.x > -20 && d.x < W + 20 ? "" : "hidden"; if (q.el.style.visibility !== seenIt) q.el.style.visibility = seenIt;
    }
  };
  function frame(t: number): void {
    const gap = t - last, dt = Math.min(0.05, Math.max(0.001, gap / 1000)); last = t; raf = 0;
    if (draw && !lost) {
      const how = pace.took(gap);
      if (how === "softer") size();
      if (how === "stop") { rememberStill(); canvas.getContext("webgl")?.getExtension("WEBGL_lose_context")?.loseContext(); rest(); return; }
    }
    let moving = false;
    for (const g of [...Object.values(cam), ...lamps, ...tint, ...look, dim, up, arch, door]) if (g.step(dt)) moving = true;
    for (const s of all) { const a = s.x.step(dt), b = s.y.step(dt), c = s.lit.step(dt); if (a || b || c) moving = true; else if (s.gone) { s.box.remove(); all.delete(s); } }
    // The head turns a little into the way it is going, and level again on arrival.
    cam.turn.to = Math.max(-0.12, Math.min(0.12, cam.x.v * 0.012));
    const p = pose();
    const lights: number[] = [];
    lamps.forEach((g, i) => { const c = i === 0 ? tint.map((q) => q.at) : i === 3 ? WARM : i === 4 ? LOUNGE : i === 5 ? DAY : KEY; for (const q of c) lights.push(q * g.at); });
    if (draw && !lost) draw(matrix(p, W, H, up.at), { ...p, eye: p.eye - up.at / H }, lights, door.at * 1.7, arch.at, 0.5 * (canvas.height / H) * 0.62 * Math.min(W, 620) / 0.63);
    shade.style.opacity = Math.min(1, dim.at).toFixed(3);
    place(p);
    if (now) now.box.style.setProperty("--lit", now.lit.at.toFixed(3));
    if (moving || t - awake < 400) raf = requestAnimationFrame(frame); else look[0].to = look[1].to = 0;
  }
  /** From here on the still picture stands behind the app. */
  const rest = () => { still = true; draw = null; box.classList.add("wd-still"); size(); aim(); };
  const settle = () => { for (const g of [...Object.values(cam), ...lamps, ...tint, dim, up, arch, door]) g.jump(g.to); for (const s of all) { s.x.jump(s.x.to); s.y.jump(s.y.to); } };
  const aim = () => {
    const to = POSES[still ? "home" : scene.spot]; cam.x.to = to.x; cam.y.to = to.y; cam.z.to = to.z; cam.eye.to = to.eye;
    // A long way takes a little longer, so nothing ever rushes past.
    const far = Math.hypot(to.x - cam.x.at, to.y - cam.y.at), soft = Math.min(1.5, 0.75 + far * 0.06); for (const g of Object.values(cam)) g.soft = soft; cam.turn.soft = 0.5;
    lightsFor(scene.spot, scene.light ?? 1).forEach((v: Lights[number], i) => { const g = lamps[i]; if (g) g.to = v; });
    ringTint(scene.hour ?? null).forEach((v, i) => { const g = tint[i]; if (g) g.to = v; });
    arch.to = -1.9 + 3.6 * Math.max(0, Math.min(1, scene.reached ?? 0)); dim.to = scene.dim ?? 0;
    if (now) { const [x, y] = PARKING[still ? "stage" : scene.park]; now.x.soft = now.y.soft = 1.3; now.x.to = x; now.y.to = y; now.lit.to = litOf(scene); }
    if (still) settle(); wake();
  };
  const quiet = { passive: true, signal };
  addEventListener("resize", () => { size(); wake(); }, quiet);
  if (!still) {
    addEventListener("pointermove", (e) => { look[0].to = (e.clientX / innerWidth) * 2 - 1; look[1].to = (e.clientY / innerHeight) * 2 - 1; wake(); }, quiet);
    addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") { look[0].to = look[1].to = 0; wake(); } }, quiet);
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else wake(); }, { signal });
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; canvas.style.opacity = "0"; }, { signal });
  const world: World = {
    go(next) { scene = { ...scene, ...next }; aim(); },
    car(next) {
      if (next && now && now.box.dataset["src"] === next.src) return;
      const from = still ? 0 : next?.from ?? 0, old = now, [x, y] = PARKING[still ? "stage" : scene.park]; now = null;
      if (old) { old.gone = true; old.lit.soft = 0.3; old.lit.to = 0; if (from) { old.x.soft = 0.7; old.x.to = old.x.at - from * 1.2; } old.box.classList.add("wd-out"); setTimeout(() => { old.box.remove(); all.delete(old); wake(); }, still ? 0 : 320); }
      if (next) {
        const b = el("wd-car"), img = el("wd-body", "img") as HTMLImageElement, shine = el("wd-shine", "img") as HTMLImageElement;
        b.dataset["src"] = next.src; for (const i of [img, shine]) { i.alt = ""; i.draggable = false; i.decoding = "async"; i.src = next.src; }
        img.onload = () => { b.classList.add("wd-here"); wake(); }; b.append(img, shine); cars.append(b);
        now = { box: b, x: new Glide(x + from * 1.2, x, 0.9), y: new Glide(y, y, 0.95), gone: false, lit: new Glide(from ? 0 : litOf(scene), litOf(scene), 0.8) }; all.add(now);
      }
      wake();
    },
    lift(v) { up.to = v; if (still) up.jump(v); wake(); },
    pin(e, at, scroll) { const q = { el: e, at, scroll }; pins.add(q); wake(); return () => { pins.delete(q); }; },
    async enter(full) {
      if (still) return;
      // Morning mist: the court and the car come out of it while the view settles. No photo ever slides in.
      dim.jump(1); dim.soft = full && now ? 2.4 : 0.9; cam.y.jump(cam.y.to + (full && now ? 2.2 : 0.6)); aim();
      if (!full || !now) { await wait(700); dim.soft = 0.45; return; }
      for (const g of Object.values(cam)) g.soft = 2.6; wake();
      await wait(1300); world.sweep(); await wait(900); dim.soft = 0.45;
    },
    sweep() { const s = now?.box; if (!s || still) return; s.classList.remove("wd-sweep"); void s.offsetWidth; s.classList.add("wd-sweep"); },
    stop() { cancelAnimationFrame(raf); raf = 0; for (const e of [canvas, cars, shade]) e.remove(); canvas.getContext("webgl")?.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
  signal.addEventListener("abort", () => world.stop(), { once: true });
  size(); aim();
  void (async () => {
    if (still) throw new Error("still");
    const [bytes, a, b] = await Promise.all([fetch("/world/hall.bin").then((r) => { if (!r.ok) throw new Error("hall"); return r.arrayBuffer(); }), picture("/world/light-a.webp"), picture("/world/light-b.webp")]);
    if (signal.aborted) return;
    // A phone that would have to draw this without its graphics chip gets the still picture at once.
    const gl = canvas.getContext("webgl", { failIfMajorPerformanceCaveat: true, alpha: true, premultipliedAlpha: true, antialias: true, powerPreference: "low-power" }); if (!gl) throw new Error("no 3D here");
    draw = painter(gl, bytes, [a, b], () => [canvas.width, canvas.height]); canvas.classList.add("wd-here"); wake();
  })().catch(() => { if (!signal.aborted) rest(); });
  return world;
}
