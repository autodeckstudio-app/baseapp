// The building wakes up, then you walk in: lamps, sign, windows, and one camera that goes up the ramp, through the glass
// into the hall, down into the garage and across to the wash bay. Scroll is the walk.
import { all, calm, one } from "../lib/dom";
import { picture, program, texture, triangle, uniforms } from "../lib/shader";

// The front is four pictures of the same building, one for each group of lights, added together. R is the room you are in.
const WALK = `precision highp float;varying vec2 v;uniform sampler2D A,L,W,S,R;uniform vec2 c,view,rf,ro,wc,ws;uniform vec4 lm,wn,sg;uniform float o,mb,full,rg;
vec3 g(sampler2D t,vec2 q){vec3 x=texture2D(t,q).rgb;return x*x;}
float st(float e,float x){return smoothstep(e-.045,e+.045,x);}
vec3 front(vec2 q){float x=q.x;
 float l=mix(mix(lm.x,lm.y,st(.20,x)),mix(lm.z,lm.w,st(.81,x)),st(.49,x));
 float w=x<.309?wn.x:x<.446?wn.y:x<.582?wn.z:wn.w;w=mix(w,(wn.y+wn.z)*.5,smoothstep(.606,.62,q.y));
 float s=q.y<.45?smoothstep(0.,.10,sg.x*.46-abs(x-.4945)):x<.4?sg.y:x<.774?sg.z:sg.w;
 return g(A,q)*.25+g(L,q)*l+g(W,q)*w+g(S,q)*s;}
void main(){vec2 u=vec2(v.x,1.-v.y),d=(u-.5)*view,p=c+d;
 float gnd=clamp((p.y-.61)/.39,0.,1.);p=c+d/(1.+1.1*o*gnd);
 vec3 f=vec3(0.);if(mb>.002){for(int i=0;i<6;i++)f+=front(c+(p-c)*(1.-mb*float(i)/6.));f/=6.;}else f=front(p);
 f=sqrt(clamp(f,0.,1.));
 float fa=smoothstep(.0,.24,p.y)*(1.-smoothstep(.80,.96,p.y))*smoothstep(0.,.075,p.x)*(1.-smoothstep(.93,1.,p.x));
 vec2 r=ro+(vec2(u.x,u.y/rg)-.5)*rf;vec3 h=texture2D(R,r).rgb;
 vec2 e=(abs(p-wc)-ws)/(view.y*.05+.0015);float in_=(1.-smoothstep(-1.,1.,max(e.x,e.y)));
 float k=smoothstep(.42,.74,o)*max(in_,full);
 float edge=rg>.99?smoothstep(0.,.16,u.y)*(1.-smoothstep(.70,1.,u.y)):mix(1.,1.-smoothstep(rg*.62,rg,u.y),max(k,smoothstep(.1,.5,o)));
 vec3 m=mix(f*fa,h*mix(1.,.97,k),k);float al=mix(fa,1.,k)*edge;
 float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;
 gl_FragColor=vec4(m*edge+n/255.*al,al);}`;
const FRONT = 2036 / 1060;
// Each room: the middle of its opening on the front and half its size; then where to look in its own picture, wide and tall.
const ROOMS = [
  { file: "hall", c: [0.446, 0.512], w: [0.131, 0.096], wide: [0.5, 0.5], tall: [0.5, 0.5] },
  { file: "garage", c: [0.158, 0.715], w: [0.03, 0.045], wide: [0.445, 0.5], tall: [0.57, 0.5] },
  { file: "foam", c: [0.704, 0.676], w: [0.062, 0.032], wide: [0.5, 0.5], tall: [0.5, 0.6] },
] as const;
/** Parts of the scroll: start to come closer, inside, start to leave, outside again. */
const TURNS = [[0.09, 0.25, 0.35, 0.45], [0.43, 0.51, 0.6, 0.7], [0.67, 0.765, 0.86, 0.955]] as const;
/** The places in the scroll where you stand inside a room. */
const STAND = [0.3, 0.555, 0.81];
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (6 * x - 15) + 10)), mix = (a: number, b: number, k: number) => a + (b - a) * k, unit = (x: number) => Math.min(1, Math.max(0, x));
const wake = (x: number) => (x < 0 ? 0 : x < 0.07 ? (x / 0.07) * 0.8 : x < 0.15 ? 0.8 - ((x - 0.07) / 0.08) * 0.65 : x < 0.3 ? 0.15 : 0.15 + 0.85 * ease((x - 0.3) / 0.8));
const onPhone = () => innerWidth < 800 || innerWidth < innerHeight;

function start(box: HTMLElement): void {
  const deck = one(".deck", box)!, canvas = document.createElement("canvas"), look: WebGLContextAttributes = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: "low-power" };
  const two = canvas.getContext("webgl2", look), gl: WebGLRenderingContext | null = two ?? canvas.getContext("webgl", look);
  if (!gl) return;
  const says = all(".says > div", deck), tabs = all(".spots button", deck), doors = all(".doors button", deck);
  canvas.setAttribute("aria-hidden", "true");
  deck.prepend(canvas);
  box.classList.add("moving");
  // The walk is taller than the still picture, so a link to something below it is followed again.
  const named = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
  if (named && box.compareDocumentPosition(named) & Node.DOCUMENT_POSITION_FOLLOWING) named.scrollIntoView();
  const giveUp = () => { box.classList.remove("moving"); canvas.remove(); for (const s of says) s.inert = false; };

  let u: ReturnType<typeof uniforms> = {}, ready = false, frame = 0, last = 0, at = 0, lit = 0, speed = 0, scale = 1, slow = 0, near = false, drawn = "", still = 0, crisp = false, tall = false, share = 1, middle = 0.5;
  const rooms: Array<{ t: WebGLTexture; ratio: number }> = [];
  const size = () => {
    const w = deck.clientWidth, h = deck.clientHeight, d = Math.min(devicePixelRatio || 1, 1.5) * (crisp ? 1 : scale), k = Math.min(1, 1680 / (w * d));
    canvas.width = Math.round(w * d * k); canvas.height = Math.round(h * d * k);
    tall = onPhone();
    // On a phone the picture keeps the upper part and the words stand below it, so it is measured from the words.
    share = tall ? Math.min(0.9, says[2]!.offsetTop / h + 0.03) : 1;
    const first = says[0]!, line = one("p", first)!, list = one(".doors", first)!;
    middle = tall ? (first.offsetTop + (line.offsetTop + line.offsetHeight + list.offsetTop) / 2) / h : 0.5;
    gl.viewport(0, 0, canvas.width, canvas.height);
    drawn = "";
  };
  const draw = () => {
    const ba = deck.clientWidth / deck.clientHeight, i = at < 0.44 ? 0 : at < 0.685 ? 1 : 2, q = TURNS[i]!, p = ROOMS[i]!;
    const o = unit(at < q[1] ? (at - q[0]) / (q[1] - q[0]) : at > q[2] ? 1 - (at - q[2]) / (q[3] - q[2]) : 1), inside = unit((at - q[1]) / (q[2] - q[1])), e = ease(o);
    const t = lit ? (performance.now() - lit) / 1000 : -1, key = [i, at.toFixed(4), Math.min(t, 5), speed.toFixed(3), canvas.width].join();
    if (key === drawn) return;
    drawn = key;
    // The whole building: as wide as fits, a little closer at the start than at the end. Between two rooms the camera only steps back halfway.
    const drift = tall ? 1 : at < 0.1 ? 1 - 0.05 * ease(at / 0.1) : at > 0.94 ? 1 - 0.05 * (1 - ease((at - 0.94) / 0.06)) : 0.95;
    const out = (tall ? (0.9 * FRONT) / ba : Math.min(1.02, FRONT / ba)) * drift, first = at > 0.35 && at < 0.51, second = at > 0.6 && at < 0.765;
    const height = Math.exp(mix(Math.log(out * (first || second ? 0.62 : 1)), Math.log(0.075), e)), pan = ease(Math.min(1, o * 1.7));
    let hx = 0.4945, hy = tall ? 0.53 : 0.545;
    if (first || second) { const a = ROOMS[first ? 0 : 1]!, b = ROOMS[first ? 1 : 2]!, k = ease(first ? (at - 0.35) / 0.16 : (at - 0.6) / 0.165); hx = mix(a.c[0], b.c[0], k); hy = mix(a.c[1], b.c[1], k); }
    gl.uniform2f(u.c!, mix(hx, p.c[0], pan), mix(hy, p.c[1], pan) + (0.5 - mix(middle, share * 0.5, pan)) * height);
    gl.uniform2f(u.view!, (height * ba) / FRONT, height); gl.uniform1f(u.o!, o); gl.uniform1f(u.full!, ease((o - 0.74) / 0.2));
    gl.uniform2f(u.wc!, p.c[0], p.c[1]); gl.uniform2f(u.ws!, p.w[0], p.w[1]); gl.uniform1f(u.rg!, share);
    gl.uniform1f(u.mb!, scale > 0.7 && o > 0.02 && o < 0.8 ? Math.min(0.22, Math.abs(speed) * 1.6) : 0);
    const room = rooms[i];
    if (room) {
      const zoom = 1.34 - (tall ? 0.3 : 0.26) * e - (tall ? 0.04 : 0.08) * inside, frameRatio = ba / share, narrow = frameRatio < room.ratio;
      const fw = narrow ? frameRatio / room.ratio / zoom : 1 / zoom, fh = narrow ? 1 / zoom : room.ratio / frameRatio / zoom, keep = (x: number, f: number) => Math.min(1 - f / 2, Math.max(f / 2, x)), to = tall ? p.tall : p.wide;
      gl.uniform2f(u.rf!, fw, fh); gl.uniform2f(u.ro!, keep(to[0], fw), keep(to[1], fh));
      gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, room.t);
    } else gl.uniform1f(u.o!, Math.min(o, 0.4));
    gl.uniform4f(u.lm!, wake(t - 0.1), wake(t - 0.5), wake(t - 0.32), wake(t - 0.75));
    gl.uniform4f(u.wn!, wake(t - 1.75), wake(t - 1.35), wake(t - 1.5), wake(t - 1.95));
    gl.uniform4f(u.sg!, ease((t - 0.85) / 1.1) * 1.3, wake(t - 2.3), wake(t - 2.5), wake(t - 2.68));
    triangle(gl);
    const saying = tall ? (at > 0.955 ? 4 : at < 0.14 ? 0 : i + 1) : at > 0.965 ? 4 : o > 0.7 ? i + 1 : at < 0.07 ? 0 : -1;
    for (const [k, x] of says.entries()) { x.classList.toggle("on", k === saying); x.inert = k !== saying; }
    for (const [k, x] of tabs.entries()) x.setAttribute("aria-pressed", String(saying === k + 1));
    deck.classList.toggle("start", saying === 0);
  };
  const goal = () => { const r = box.getBoundingClientRect(); return unit(-r.top / (r.height - deck.clientHeight)); };
  const loop = (ts: number) => {
    frame = 0;
    if (!canvas.isConnected) return;
    const step = Math.min(80, ts - last), before = at, to = goal();
    last = ts;
    if (!lit && box.getBoundingClientRect().top < innerHeight * 0.45) lit = ts;
    at += (to - at) * (1 - Math.exp(-step / 110));
    if (Math.abs(to - at) < 0.0002) at = to;
    speed = mix(speed, (at - before) * (16 / Math.max(8, step)) * 10, 0.35);
    if (Math.abs(speed) < 0.002) speed = 0;
    // A slow phone moves with fewer points and gets the full picture back the moment it rests.
    if (step > 27 && lit && ts - lit > 1200 && at !== before) { if (++slow > 22 && scale > 0.55) { scale *= 0.78; slow = 0; size(); } } else slow = Math.max(0, slow - 0.4);
    if (at === to && !speed && lit && ts - lit > 5000) { still ||= ts; if (!crisp && scale < 1 && ts - still > 220) { crisp = true; size(); } } else { still = 0; if (crisp) { crisp = false; size(); } }
    draw();
    if (near && !document.hidden) frame = requestAnimationFrame(loop);
  };
  const go = () => { if (!frame && ready && near && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(loop); } };

  // The heavy steps wait for a pause in the scroll, unless the building is about to be seen.
  let moved = 0;
  addEventListener("scroll", () => { moved = performance.now(); }, { passive: true });
  const pause = () => new Promise<void>((done) => { const look = () => { if (performance.now() - moved > 160 || box.getBoundingClientRect().top < innerHeight * 1.15) requestAnimationFrame(() => done()); else setTimeout(look, 60); }; look(); });
  const get = async (file: string) => { const i = await picture(`/pictures/real/${file}.webp`); return "createImageBitmap" in window ? createImageBitmap(i) : i; };
  const load = async () => {
    try {
      const front = await Promise.all(["dusk", "lamps", "windows", "sign"].map((f) => get(`front-${f}`)));
      await pause();
      u = uniforms(gl, program(gl, WALK), ["A", "L", "W", "S", "R", "c", "view", "rf", "ro", "wc", "ws", "lm", "wn", "sg", "o", "mb", "full", "rg"]);
      for (const [i, n] of ["A", "L", "W", "S", "R"].entries()) gl.uniform1i(u[n]!, i);
      for (const [i, f] of front.entries()) { texture(gl, i, f, { small: !!two }); await pause(); }
      ready = true; size(); at = goal(); go(); canvas.classList.add("on");
      for (const f of await Promise.all(ROOMS.map((r) => get(`room-${r.file}${onPhone() ? "-tall" : ""}`)))) { await pause(); rooms.push({ t: texture(gl, 4, f, { small: !!two }), ratio: f.width / f.height }); drawn = ""; }
    } catch { if (!ready) giveUp(); }
  };
  new IntersectionObserver((l) => { near = l[0]!.isIntersecting; go(); }).observe(box);
  new IntersectionObserver((l, watch) => { if (l[0]!.isIntersecting) { watch.disconnect(); void load(); } }, { rootMargin: "350% 0px" }).observe(box);
  document.addEventListener("visibilitychange", go);
  new ResizeObserver(() => { if (ready) { size(); draw(); } }).observe(deck);
  canvas.addEventListener("webglcontextlost", () => { if (canvas.isConnected) giveUp(); });
  for (const b of [...tabs, ...doors]) b.addEventListener("click", () => { const r = box.getBoundingClientRect(); scrollTo({ top: scrollY + r.top + STAND[Number(b.dataset.room)]! * (r.height - deck.clientHeight), behavior: "smooth" }); });
}
if (!calm()) for (const box of all("[data-walk]")) start(box);
