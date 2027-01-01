// How pages come and go over the studio world. The page that leaves slides out piece by piece while the next one comes
// in from the other side; Back runs it the other way; a form rises from below and sinks again. What was touched grows
// into the page it opens. Only transform and opacity move, for at most 0.42 s, and nothing waits for it.
export type Way = "on" | "back" | "left" | "right" | "up" | "down" | "here";
const TABS = ["bookings", "catalogue", "", "garage", "profile"];
const clean = (path: string) => path.replace(/(^|\/)\([^)]*\)/g, "").replace(/^\/|\/$/g, "");
const tabOf = (path: string) => TABS.indexOf(clean(path));
/** Pages that are a form or a paper: a sheet over the room, not another place. */
const SHEETS = [/^book\//, /^visit/, /^garage\/add/, /^quote-request/, /^(bookings\/)?invoice/, /^bookings\/(reschedule|inspection)/, /^membership\/(purchase|usage)/, /^cars\/sell/, /^store\/(bag|checkout)/, /^catalogue\/enquiry/, /^approvals\//, /^checkup/, /^licence/, /^settings/];
export const isSheet = (path: string): boolean => { const p = clean(path); return SHEETS.some((r) => r.test(p)); };

/** The pages behind this one, newest last. */
export class Trail {
  private paths: string[] = [];
  private from = new Map<string, unknown>();
  way(to: string, touched: unknown = null): { way: Way; touched: unknown } {
    const now = this.paths[this.paths.length - 1];
    if (now === undefined) { this.paths = [to]; return { way: "here", touched: null }; }
    if (now === to) return { way: "here", touched: null };
    const a = tabOf(now), b = tabOf(to);
    if (a >= 0 && b >= 0) { this.paths.push(to); return { way: b > a ? "left" : "right", touched: null }; }
    const at = this.paths.lastIndexOf(to);
    if (at >= 0) { const was = this.from.get(now) ?? null; this.paths.length = at + 1; return { way: isSheet(now) ? "down" : "back", touched: was }; }
    this.paths.push(to); if (this.paths.length > 40) this.paths.shift();
    this.from.set(to, touched);
    return { way: isSheet(to) ? "up" : "on", touched };
  }
}

const OUT = "cubic-bezier(.5,0,.8,.4)", IN = "cubic-bezier(.16,.9,.28,1)";
const trail = new Trail();
let touch: { box: DOMRect; at: number } | null = null, listening = false, leaving: { el: HTMLElement; floor: DOMRect | null } | null = null;
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const holder = () => document.getElementById("ad-leaving");
const here = () => typeof document !== "undefined" && !document.hidden;

export function watchTouches(): void {
  if (listening || typeof document === "undefined") return;
  listening = true;
  addEventListener("pointerdown", (e) => { const el = (e.target as Element | null)?.closest?.("[role=button],a,button"); touch = el ? { box: el.getBoundingClientRect(), at: performance.now() } : null; }, { passive: true, capture: true });
}

/** The parts of a page that move on their own, top to bottom, only those on the screen. */
function parts(page: HTMLElement): HTMLElement[] {
  const head = page.querySelector<HTMLElement>("[data-part=head]"), floor = page.querySelector<HTMLElement>("[data-part=floor]"), all = [...(head ? [head] : []), ...(floor ? ([...floor.children] as HTMLElement[]) : [])];
  return (all.length ? all : [page]).filter((e) => { const b = e.getBoundingClientRect(); return b.height > 0 && b.top < innerHeight && b.bottom > 0; }).slice(0, 8);
}
/** A page is about to close: keep a picture of it to send off. */
export function pageLeaves(page: HTMLElement | null): void {
  const to = page && here() && !still() ? holder() : null;
  if (!page || !to) return;
  const scroll = page.querySelector<HTMLElement>("[data-testid=screen-scroll]"), y = scroll?.scrollTop ?? 0, copy = page.cloneNode(true) as HTMLElement;
  copy.setAttribute("aria-hidden", "true"); copy.setAttribute("inert", "");
  for (const e of [copy, ...copy.querySelectorAll<HTMLElement>("[data-testid],[id],[data-mv]")]) { if (e.dataset["testid"] === "screen-scroll") e.dataset["scroll"] = "1"; e.removeAttribute("data-testid"); e.removeAttribute("id"); e.removeAttribute("data-mv"); }
  leaving?.el.remove();
  copy.style.cssText += ";position:absolute;inset:0;pointer-events:none"; to.append(copy);
  const inner = copy.querySelector<HTMLElement>("[data-scroll]"); if (inner) inner.scrollTop = y;
  const mine = leaving = { el: copy, floor: null };
  // Whatever follows, the picture never stays.
  setTimeout(() => { copy.remove(); if (leaving === mine) leaving = null; }, 900);
}

const shift: Record<Way, [string, string]> = { on: ["-46%", "62%"], back: ["62%", "-46%"], left: ["-104%", "104%"], right: ["104%", "-104%"], up: ["0", "0"], down: ["0", "0"], here: ["0", "0"] };
/** A page has opened (or come back): bring it in, send the last one off. */
export function pageArrives(page: HTMLElement): void {
  if (!here()) return;
  if (still() || typeof page.animate !== "function") { leaving?.el.remove(); leaving = null; trail.way(location.pathname); return; }
  const shown = page.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 90 });
  requestAnimationFrame(() => {
    shown.cancel();
    const near = touch && performance.now() - touch.at < 900 ? touch.box : null, { way, touched } = trail.way(location.pathname, near), old = leaving; leaving = null; touch = null;
    const [out, into] = shift[way], go = (e: HTMLElement, frames: Keyframe[], ms: number, wait: number, easing: string, fill: FillMode) => e.animate(frames, { duration: ms, delay: wait, easing, fill });
    if (old) {
      let last: Animation;
      if (way === "down") last = go(old.el, [{ transform: "none" }, { transform: "translateY(100%)" }], 300, 0, OUT, "forwards");
      else if (way === "up" || way === "here") last = go(old.el, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: way === "up" ? "scale(.96)" : "none" }], 200, 0, "ease-out", "forwards");
      else { const list = parts(old.el); last = go(old.el, [{ opacity: 1 }, { opacity: 0 }], 260, 60, "ease-in", "forwards"); list.forEach((e, i) => go(e, [{ transform: "none" }, { transform: `translateX(${out})` }], 260, Math.min(i, 5) * 16, OUT, "forwards")); }
      last.onfinish = last.oncancel = () => old.el.remove();
    }
    if (way === "up") { go(page, [{ transform: "translateY(100%)" }, { transform: "none" }], 400, 0, IN, "backwards"); return; }
    if (way === "down" || way === "here") { go(page, [{ opacity: 0 }, { opacity: 1 }], 220, 0, "ease-out", "backwards"); return; }
    parts(page).forEach((e, i) => go(e, [{ opacity: 0, transform: `translateX(${into})` }, { opacity: 1, transform: "none" }], 340, 30 + Math.min(i, 5) * 22, IN, "backwards"));
    const box = touched as DOMRect | null;
    if (box && box.width > 90) grow(page, box, way === "back");
  });
}

/** A pane of glass between what was touched and the page it opened. */
function grow(page: HTMLElement, from: DOMRect, back: boolean): void {
  const floor = page.querySelector("[data-part=floor]")?.getBoundingClientRect(), to = holder();
  if (!floor || !to) return;
  const home = to.getBoundingClientRect(), pane = document.createElement("div"), top = Math.max(0, floor.top), w = Math.min(floor.width, innerWidth), h = Math.max(120, innerHeight - top);
  pane.className = "pm-pane"; pane.style.cssText = `left:${floor.left - home.left}px;top:${top - home.top}px;width:${w}px;height:${h}px`;
  const small = { transform: `translate(${from.left - floor.left}px,${from.top - top}px) scale(${from.width / w},${from.height / h})`, opacity: 0.9 }, big = { transform: "none", opacity: 0 };
  to.append(pane);
  const a = pane.animate(back ? [{ ...big, opacity: 0.5 }, { ...small, opacity: 0 }] : [small, { ...big, opacity: 0.5, offset: 0.7 }, big], { duration: 380, easing: IN, fill: "forwards" });
  a.onfinish = a.oncancel = () => pane.remove();
}
