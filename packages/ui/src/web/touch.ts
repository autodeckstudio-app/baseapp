// Finger movements for the three web apps, in one place. A movement does what a tap already does, so a page only
// marks its parts and writes no code for it:
//   data-page          the scrolling page            data-tabs   its row of tabs: a side swipe opens the one beside it
//   data-pull          pull down at the top reloads  data-swipe  a part with its own side swipe (onSideSwipe)
//   data-close         the Close button of a panel that comes up from the bottom (dragDown)
import { swipeStep } from "./swipe-step.js";

interface Style { transform: string; transition: string; animation: string; opacity: string; cssText: string }
interface El {
  scrollTop: number; scrollWidth: number; clientWidth: number; textContent: string; className: string; isConnected: boolean; value?: string;
  readonly offsetParent: unknown; readonly parentElement: El | null; readonly style: Style;
  matches(q: string): boolean; closest(q: string): El | null; querySelector(q: string): El | null; querySelectorAll(q: string): ArrayLike<El>;
  getAttribute(n: string): string | null; click(): void; remove(): void; appendChild(e: El): void;
  addEventListener(n: string, f: (e: Touches) => void, o: { passive: boolean }): void;
  removeEventListener(n: string, f: (e: Touches) => void): void;
}
interface Touches { target: El; touches: ArrayLike<{ clientX: number; clientY: number }>; timeStamp: number; cancelable: boolean; preventDefault(): void }
interface Doc { body: El; head: El; activeElement: El | null; createElement(t: string): El; addEventListener: El["addEventListener"] }
interface Win { document?: Doc; innerWidth: number; navigator: { onLine: boolean }; location: { reload(): void }; getComputedStyle(e: El): { overflowX: string; overflowY: string } }
const win = globalThis as unknown as Win;

/** The phone's own Back gesture starts here. */
const EDGE = 24;
const PULL = 76, SHEET = 90;
const TYPING = "input,textarea,select,[contenteditable=true]";
const own = new Map<string, (step: 1 | -1) => void>();
/** A part marked data-swipe={name} answers side swipes itself, like the car on Home. Returns its undo. */
export function onSideSwipe(name: string, go: (step: 1 | -1) => void): () => void {
  own.set(name, go);
  return () => { if (own.get(name) === go) own.delete(name); };
}

/** Whether something between the finger and the page scrolls that way by itself, such as a row of days. */
function scrolls(from: El, root: El, side: boolean): boolean {
  for (let e: El | null = from; e && e !== root; e = e.parentElement) {
    if (side ? e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(win.getComputedStyle(e).overflowX) : e.scrollTop > 0) return true;
  }
  return false;
}

/** Something typed and not saved: a movement must not throw it away. */
const typed = (root: El): boolean => Array.from(root.querySelectorAll("textarea,input:not([type]),input[type=text],input[type=tel],input[type=email],input[type=number]")).some((i) => !!i.value && i.offsetParent !== null);

/** With tabs inside tabs (film under Protect) the inner row goes first; at its end the outer row moves. */
function openNext(root: El, step: 1 | -1): void {
  for (const row of Array.from(root.querySelectorAll("[data-tabs]")).reverse()) {
    if (row.offsetParent === null) continue;
    const tabs = Array.from(row.querySelectorAll("a,button,[role=tab],[role=radio],[role=button]"));
    const now = tabs.findIndex((t) => ["aria-selected", "aria-checked", "aria-current"].some((a) => !["false", null].includes(t.getAttribute(a))));
    const next = now < 0 ? undefined : tabs[now + step];
    if (next) { next.click(); return; }
  }
}

type Hear = (e: Touches) => void;
/**
 * The rest of a touch is heard on the part it began on. When a list arrives and replaces that part under the
 * finger, the browser still tells the old part, and nobody above it.
 */
function follow(from: El, move: Hear, end: Hear, cancel: Hear, passive: boolean): void {
  const off = (): void => { from.removeEventListener("touchmove", move); from.removeEventListener("touchend", last); from.removeEventListener("touchcancel", gone); };
  const last: Hear = (e) => { off(); end(e); }, gone: Hear = (e) => { off(); cancel(e); };
  from.addEventListener("touchmove", move, { passive });
  from.addEventListener("touchend", last, { passive: true });
  from.addEventListener("touchcancel", gone, { passive: true });
}

const RING = "position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 10px);z-index:70;width:36px;height:36px;margin-left:-18px;border-radius:50%;background:#fff;box-shadow:0 6px 18px rgba(0,0,0,.24);display:grid;place-items:center;pointer-events:none;will-change:transform;transform:translateY(-60px)";
const RULES = "[data-page]{touch-action:pan-y pinch-zoom}@keyframes ad-pull{to{transform:rotate(1turn)}}.ad-pull i{display:block;width:16px;height:16px;box-sizing:border-box;border-radius:50%;border:2px solid rgba(20,22,26,.18);border-top-color:rgb(20,22,26)}.ad-pull--on i{animation:ad-pull .7s linear infinite}";

let installed = false;
/** Once per app. Listens passively, so scrolling never waits for it. */
export function installTouch(): void {
  const doc = win.document;
  if (!doc?.head || installed) return;
  installed = true;
  const css = doc.createElement("style");
  css.textContent = RULES;
  doc.head.appendChild(css);
  let at: { x: number; y: number; root: El; pull: boolean; scrolls: boolean; own: string | null } | null = null, ring: El | null = null, far = 0;
  const drop = (): void => { const r = ring; ring = null; far = 0; if (r) { r.style.transition = "transform .2s ease-out"; r.style.transform = "translateY(-60px)"; setTimeout(() => r.remove(), 220); } };

  const move: Hear = (e) => {
    const p = e.touches[0];
    if (!at?.pull || !p || e.touches.length > 1) return;
    const dx = Math.abs(p.clientX - at.x), dy = p.clientY - at.y;
    if (!ring) {
      if (dx > 10 && dx > dy || dy < -6) { at.pull = false; return; }
      if (dy < 16) return;
      ring = doc.createElement("div"); ring.className = "ad-pull"; ring.style.cssText = RING; ring.appendChild(doc.createElement("i")); doc.body.appendChild(ring);
    }
    far = Math.max(0, dy);
    const down = Math.min(far, PULL + (far - PULL) * 0.2);
    ring.style.transform = `translateY(${Math.round(down * 0.8 - 46)}px) rotate(${Math.round(far * 2)}deg)`;
    ring.style.opacity = far >= PULL ? "1" : ".7";
  };

  const end: Hear = (e) => {
    const s = at, p = (e as unknown as { changedTouches: Touches["touches"] }).changedTouches[0];
    at = null;
    if (!s || !p) return;
    if (ring) {
      if (far >= PULL && win.navigator.onLine) { ring.className = "ad-pull ad-pull--on"; ring.style.transform = "translateY(18px)"; ring = null; win.location.reload(); } else drop();
      return;
    }
    const step = swipeStep(p.clientX - s.x, p.clientY - s.y);
    if (!step || s.x < EDGE || s.x > win.innerWidth - EDGE || s.scrolls) return;
    const go = s.own ? own.get(s.own) : undefined;
    if (go) go(step); else if (!typed(s.root)) openNext(s.root, step);
  };
  const cancel: Hear = () => { at = null; drop(); };

  doc.addEventListener("touchstart", (e) => {
    drop(); at = null;
    const p = e.touches[0], from = e.target, root = from.closest?.("[data-page]");
    if (!p || !root || e.touches.length > 1 || from.closest(TYPING)) return;
    const page = root.matches("[data-pull]") ? root : root.querySelector("[data-pull]");
    at = { x: p.clientX, y: p.clientY, root, scrolls: scrolls(from, root, true), own: from.closest("[data-swipe]")?.getAttribute("data-swipe") ?? null, pull: !!page && page.scrollTop <= 0 && !scrolls(from, page, false) && !doc.activeElement?.matches(TYPING) && !typed(root) };
    follow(from, move, end, cancel, true);
  }, { passive: true });
}

const held = new WeakSet<object>();
/** ref for a panel that comes up from the bottom: it follows the finger down, and past a point it closes by its own Close button. */
export function dragDown(node: unknown): void {
  const el = node as El | null;
  if (!el?.addEventListener || held.has(el)) return;
  held.add(el);
  let at: { x: number; y: number; t: number } | null = null, far: number | null = null;
  const rest = (): void => { el.style.transition = ""; el.style.transform = ""; el.style.animation = ""; };
  const move: Hear = (e) => {
    const p = e.touches[0];
    if (!at || !p) return;
    const dy = p.clientY - at.y;
    if (far === null) {
      // The first real movement decides: up or sideways belongs to the panel's own content.
      if (Math.abs(p.clientX - at.x) > Math.abs(dy) || dy < 0) { at = null; return; }
      if (dy < 6) return;
      el.style.animation = "none"; el.style.transition = "none";
    }
    far = Math.max(0, dy);
    if (e.cancelable) e.preventDefault();
    el.style.transform = `translateY(${far}px)`;
  };
  const end: Hear = (e) => {
    const s = at, d = far;
    at = null; far = null;
    if (!s || d === null) return;
    el.style.transition = "transform .2s ease-out";
    if (d > SHEET || (d > 32 && d / Math.max(1, e.timeStamp - s.t) > 0.5)) {
      el.style.transform = "translateY(100%)";
      el.querySelector("[data-close]")?.click();
      // A panel that is busy does not close: it comes back.
      setTimeout(() => { if (el.isConnected) rest(); }, 450);
    } else { el.style.transform = "translateY(0)"; setTimeout(() => { if (!at) rest(); }, 220); }
  };
  // Also here from the start: the browser must know before the touch that this panel may hold the scroll.
  el.addEventListener("touchmove", move, { passive: false });
  el.addEventListener("touchstart", (e) => {
    const p = e.touches[0];
    if (far !== null) rest();
    far = null;
    at = p && e.touches.length === 1 && win.innerWidth < 860 && el.scrollTop <= 0 && !scrolls(e.target, el, false) && !e.target.closest(TYPING) ? { x: p.clientX, y: p.clientY, t: e.timeStamp } : null;
    if (at) follow(e.target, move, end, end, false);
  }, { passive: true });
}
