// The studio behind the customer sign-in, live (owner approved, 29 Dec 2026). Five lights were filmed one by one and are
// added together here, over the room's measured depth, so the camera really moves: the lights come on from the back, the
// camera glides in, and a finger looks around. Pictures: public/sign-in, about 100 KB for one screen shape.
type View = "tall" | "wide";
/** How each picture was filmed: height over width, lens, vertical shift, and where the car sits in it. */
const SHOT: Record<View, { asp: number; lens: number; shift: number; car: [number, number, number, number] }> = {
  tall: { asp: 2.2, lens: 52, shift: -0.14, car: [0.1697, 0.39027, 0.84646, 0.54959] },
  wide: { asp: 1071 / 1710, lens: 33, shift: 0.02, car: [0.47661, 0.44351, 0.91871, 0.76564] },
};
export type Hall = { flash(): void; rest(): void; stop(): void };
let open: Hall | null = null;
/** The Google button talks to the scene: the headlights flash and the camera steps closer, or steps back after a problem. */
export function signalHall(what: "flash" | "rest"): void { try { open?.[what](); } catch { /* the scene is only a picture */ } }

// Every point of the sheet reads its own distance from the depth picture, on the graphics chip.
const POINTS = `attribute vec2 u;uniform mat4 m;uniform sampler2D d;uniform vec4 box;uniform vec3 shot;uniform vec2 grid;uniform float room;varying vec2 v;
void main(){v=u;vec2 c=texture2D(d,(floor(u*(grid-1.)+.5)+.5)/grid).rg;float z=52000./max(1.,floor(c.r*255.+.5)*256.+floor(c.g*255.+.5));
vec2 p=vec2((mix(box.x,box.z,u.x)-.5)*2.*shot.x,((.5-mix(box.y,box.w,u.y))*shot.y+shot.z)*2.*shot.x);
if(room>.5){if(u.x<.0001||u.x>.9999)p.x*=2.2;if(u.y<.0001)p.y+=1.;if(u.y>.9999)p.y-=1.2;}
gl_Position=m*vec4(p*z,-z,1.);}`;
const LIGHT = `precision highp float;varying vec2 v;uniform float a[5];
vec3 lin(vec3 e){e*=e;return e/(1.0035-e);}
vec3 tone(vec3 x){x=mat3(.842479,.0423282,.0423757,.0784336,.8784686,.0784336,.0792237,.0791661,.879143)*(x*1.95);
x=clamp((log2(max(x,1e-6))+12.47393)/16.5,0.,1.);vec3 y=x*x,z=y*y;x=15.5*z*y-40.14*z*x+31.96*z-6.868*y*x+.4298*y+.1191*x-.00232;
x=pow(max(x,0.),vec3(1.2));float l=dot(x,vec3(.2126,.7152,.0722));x=l+1.15*(x-l);
return clamp(mat3(1.196879,-.0528969,-.0529716,-.0980209,1.151903,-.0980435,-.0990297,-.0989612,1.1510737)*x,0.,1.);}
float n(vec2 q){return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453)-.5;}`;
const ROOM = `${LIGHT}uniform sampler2D t0,t1,t2,t3,t4;void main(){vec3 c=lin(texture2D(t0,v).rgb)*a[0]+lin(texture2D(t1,v).rgb)*a[1]+lin(texture2D(t2,v).rgb)*a[2]+lin(texture2D(t3,v).rgb)*a[3]+lin(texture2D(t4,v).rgb)*a[4];gl_FragColor=vec4(tone(c)+n(gl_FragCoord.xy)/255.,1.);}`;
const CAR = `${LIGHT}uniform sampler2D t0;vec3 g(float x,float y){return lin(texture2D(t0,vec2((v.x+x)*.5,(v.y+y)/3.)).rgb);}
void main(){float k=texture2D(t0,vec2((v.x+1.)*.5,(v.y+2.)/3.)).g;if(k<.02)discard;vec3 c=g(0.,0.)*a[0]+g(1.,0.)*a[1]+g(0.,1.)*a[2]+g(1.,1.)*a[3]+g(0.,2.)*a[4];gl_FragColor=vec4(tone(c)+n(gl_FragCoord.xy)/255.,1.)*smoothstep(.02,.98,k);}`;

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (6 * x - 15) + 10));
/** A tube light strikes, dips, then holds. */
const tube = (s: number) => (s < 0 ? 0 : s < 0.05 ? 11 * s : s < 0.12 ? 0.55 - (0.5 * (s - 0.05)) / 0.07 : s < 0.2 ? 0.05 : s < 0.26 ? 0.05 + (0.75 * (s - 0.2)) / 0.06 : 0.8 + 0.2 * ease((s - 0.26) / 0.7));
const lamps = (s: number) => (s < 0 ? 0 : s < 0.08 ? 10 * s : s < 0.18 ? 0.8 - (0.65 * (s - 0.08)) / 0.1 : s < 0.3 ? 0.15 : 0.15 + 0.85 * ease((s - 0.3) / 0.9));
/** How bright each light is, `t` seconds after opening and `since` seconds after the Google button: shelves, back, middle, front, headlights. */
export function lightsAt(t: number, since: number): number[] {
  const blink = since < 0.16 ? 2.8 : since < 0.34 ? 0.04 : since < 0.5 ? 2.8 : since < 0.7 ? 0.04 : 1 + 1.8 * (1 - ease((since - 0.7) / 0.4));
  return [ease(t / 0.9), tube(t - 0.45), tube(t - 0.85), tube(t - 1.25), since >= 0 && since < 1.1 ? blink : lamps(t - 1.75)];
}

/** The camera at x, y, z metres from where the hall was filmed, always turned to the car. Column-major, ready for WebGL. */
export function cameraAt(view: View, ratio: number, x: number, y: number, z: number): Float32Array {
  const s = SHOT[view], tall = view === "tall", half = 18 / s.lens, far = tall ? 6.7 : 8, near = 0.4, end = 30;
  let hx = half * (tall ? 0.86 : 0.88), hy = hx * ratio;
  if (hy > half * s.asp * 0.94) { hy = half * s.asp * 0.94; hx = hy / ratio; }
  const yaw = Math.atan2(x, far + z), pitch = Math.atan2(y, far + z), ca = Math.cos(yaw), sa = Math.sin(yaw), cb = Math.cos(pitch), sb = Math.sin(pitch);
  const turn = [[ca, 0, -sa], [-sa * sb, cb, -ca * sb], [sa * cb, sb, ca * cb]] as const;
  const [r, u, f] = turn.map(([a, b, c]) => [a, b, c, -(a * x + b * y + c * z)]) as [number[], number[], number[]];
  const side = tall ? 0 : 0.07, lift = (s.shift * 2 * half + (tall ? -0.07 : 0)) / hy, depth = -(end + near) / (end - near), out = new Float32Array(16);
  for (let j = 0; j < 4; j++) {
    const fj = f[j] ?? 0;
    out.set([(r[j] ?? 0) / hx + side * fj, (u[j] ?? 0) / hy + lift * fj, depth * fj + (j === 3 ? (-2 * end * near) / (end - near) : 0), -fj], j * 4);
  }
  return out;
}

const picture = (src: string) => new Promise<HTMLImageElement>((ok, no) => {
  const i = new Image(); i.decoding = "async"; i.onerror = () => no(new Error(src));
  i.onload = () => { i.decode().then(() => ok(i), () => ok(i)); }; i.src = src;
});

/** Draws the hall into `box` until `signal` stops it. Rejects when this phone cannot draw it; the still picture stays then. */
export async function openHall(box: HTMLElement, view: View, signal: AbortSignal, onLost: () => void): Promise<void> {
  const at = `/sign-in/${view}-`, pics = await Promise.all(["w.webp", "c3.webp", "c2.webp", "c1.webp", "h.webp", "car.webp", "room.png", "far.png"].map((n) => picture(at + n)));
  if (signal.aborted) return;
  const canvas = document.createElement("canvas"), gl = canvas.getContext("webgl", { alpha: false, antialias: true });
  if (!gl || gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS) < 1) throw new Error("no 3D here");
  const s = SHOT[view], half = 18 / s.lens;
  const program = (paint: string) => {
    const p = gl.createProgram();
    for (const [kind, code] of [[gl.VERTEX_SHADER, POINTS], [gl.FRAGMENT_SHADER, paint]] as const) {
      const sh = gl.createShader(kind); if (!sh) throw new Error("no shader");
      gl.shaderSource(sh, code); gl.compileShader(sh); gl.attachShader(p, sh);
    }
    gl.bindAttribLocation(p, 0, "u"); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link");
    gl.useProgram(p); for (let i = 0; i < 5; i++) gl.uniform1i(gl.getUniformLocation(p, `t${i}`), i);
    gl.uniform1i(gl.getUniformLocation(p, "d"), 5); gl.uniform3f(gl.getUniformLocation(p, "shot"), half, s.asp, s.shift);
    return p;
  };
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  const texture = (img: HTMLImageElement, exact: boolean) => {
    const t = gl.createTexture(), how = exact ? gl.NEAREST : gl.LINEAR; gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, how); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, how);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img); return t;
  };
  const tex = pics.map((p, i) => texture(p, i > 5));
  /** One sheet of points over its depth picture. */
  const sheet = (paint: string, i: number, where: readonly [number, number, number, number], room: boolean) => {
    const img = pics[i]; if (!img) throw new Error("depth");
    const w = img.naturalWidth, h = img.naturalHeight, points = new Float32Array(w * h * 2), faces = new Uint16Array((w - 1) * (h - 1) * 6);
    for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = y * w + x; points.set([x / (w - 1), y / (h - 1)], n * 2);
      if (x < w - 1 && y < h - 1) { faces.set([n, n + w, n + 1, n + 1, n + w, n + w + 1], k); k += 6; }
    }
    const p = program(paint), a = gl.createBuffer(), b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, a); gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW);
    gl.uniform4f(gl.getUniformLocation(p, "box"), ...where); gl.uniform2f(gl.getUniformLocation(p, "grid"), w, h); gl.uniform1f(gl.getUniformLocation(p, "room"), room ? 1 : 0);
    const m = gl.getUniformLocation(p, "m"), l = gl.getUniformLocation(p, "a");
    return (camera: Float32Array, lights: number[]) => {
      gl.useProgram(p); gl.uniformMatrix4fv(m, false, camera); gl.uniform1fv(l, lights);
      gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, tex[i] ?? null);
      gl.bindBuffer(gl.ARRAY_BUFFER, a); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.drawElements(gl.TRIANGLES, faces.length, gl.UNSIGNED_SHORT, 0);
    };
  };
  gl.enableVertexAttribArray(0);
  const drawRoom = sheet(ROOM, 6, [0, 0, 1, 1], true), drawCar = sheet(CAR, 7, s.car, false);
  if (gl.getError() !== gl.NO_ERROR) throw new Error("drawing");

  let sharp = 2, slow = 0, seen = 0, raf = 0;
  const size = () => { const r = Math.min(devicePixelRatio || 1, sharp); canvas.width = Math.round(box.clientWidth * r); canvas.height = Math.round(box.clientHeight * r); gl.viewport(0, 0, canvas.width, canvas.height); };
  const born = performance.now(); let last = born, tapped = -Infinity, near = 0, close = 0, x = 0, y = 0, tx = 0, ty = 0, level: number | null = null;
  const look = (a: number, b: number) => { tx = Math.max(-1, Math.min(1, a)); ty = Math.max(-1, Math.min(1, b)); };
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const gap = now - last, dt = Math.min(0.05, gap / 1000), t = (now - born) / 1000; last = now;
    // A phone that cannot keep up gets a softer picture, never a jerky one.
    if (++seen > 8 && gap < 200) { slow = slow * 0.92 + gap * 0.08; if (slow > 24 && sharp > 1) { sharp = Math.max(1, sharp * 0.75); slow = seen = 0; size(); } }
    const follow = 1 - Math.exp(-dt * 3.2); x += (tx - x) * follow; y += (ty - y) * follow; close += (near - close) * (1 - Math.exp(-dt * 2.6));
    const away = 1 - ease(t / 4.2), drift = ease((t - 2.6) / 3), light = lightsAt(t, (now - tapped) / 1000);
    const camera = cameraAt(view, canvas.height / canvas.width, -0.3 * away + drift * 0.13 * Math.sin(t * 0.42) + x * 0.42, -0.2 * away + drift * 0.035 * Math.sin(t * 0.31 + 1) - y * 0.12, 0.8 * away + drift * 0.1 * Math.sin(t * 0.23) - close * 0.75);
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.clearColor(0.02, 0.022, 0.026, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    for (let i = 0; i < 5; i++) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[i] ?? null); }
    drawRoom(camera, light);
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[5] ?? null);
    // The middle frame shines hardest on the paint; calmer there.
    drawCar(camera, light.map((l, i) => (i === 2 ? l * 0.72 : l)));
  };
  const run = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }, pause = () => { cancelAnimationFrame(raf); raf = 0; };
  const quiet = { passive: true, signal };
  addEventListener("resize", size, quiet);
  addEventListener("pointermove", (e) => look((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1), quiet);
  addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") look(0, 0); }, quiet);
  addEventListener("pointercancel", () => look(0, 0), quiet);
  // Tilting works where the phone gives it without asking (Android). However it is held, that is the middle.
  addEventListener("deviceorientation", (e) => { if (e.gamma === null || e.beta === null) return; level = level === null ? e.beta : level + (e.beta - level) * 0.01; look(e.gamma / 22, (e.beta - level) / 30); }, quiet);
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); else run(); }, { signal });
  const hall: Hall = {
    flash() { tapped = performance.now(); near = 1; }, rest() { near = 0; },
    stop() { pause(); canvas.remove(); if (open === hall) open = null; gl.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
  canvas.addEventListener("webglcontextlost", () => { if (!signal.aborted) { hall.stop(); onLost(); } }, { signal });
  signal.addEventListener("abort", () => hall.stop(), { once: true });
  canvas.className = "si-pic si-live"; box.appendChild(canvas); size(); open = hall; run();
}
