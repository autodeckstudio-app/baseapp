import { all, calm, one } from "../lib/dom";
import { liveCars, liveShelf } from "../lib/live";
import { lookOf, myCar, onMyCar } from "../lib/my-car";
import { closeUp, showPicture, studioPicture, WIDE, type CarView } from "../lib/pictures";
import { CAR_PARTS, CAR_PARTS_WIDE, type CarPart } from "../../../../packages/core/src/car-parts";
import { shapeOfLook } from "../../../../packages/core/src/car-shapes";
import { openNow } from "../data/studio";
import { VISIT_STEPS } from "../data/visit-steps";

const studio = one("[data-studio]")!, set = one("[data-set]")!, wide = matchMedia(WIDE);
const lit = one<HTMLImageElement>("[data-lit]")!, dark = one<HTMLImageElement>("[data-dark]")!;

// 1. The studio. Another car means lights out, the car changes, lights on. Another colour only changes the paint.
function placeSpots(): void {
  const shape = shapeOfLook(lookOf(myCar())), at = (wide.matches ? CAR_PARTS_WIDE : CAR_PARTS)[shape];
  for (const s of all("[data-part].spot")) { const [x, y] = at[s.dataset.part as CarPart]; s.style.left = `${x}%`; s.style.top = `${y}%`; }
}
let turn = 0;
async function park(newCar: boolean): Promise<void> {
  const mine = ++turn, look = lookOf(myCar()), src = studioPicture(look, wide.matches), night = studioPicture(look, wide.matches, true);
  const ready = Promise.all([src, night].map((s) => { const i = new Image(); i.src = s; return i.decode().then(() => true, () => false); }));
  if (newCar) set.classList.add("off");
  const [came] = await Promise.all([ready, newCar && !calm() ? new Promise((r) => setTimeout(r, 260)) : null]);
  if (mine !== turn) return;
  // No connection: the car that is already here stays, with its lights on.
  if (!came.every(Boolean)) { set.classList.remove("off"); return; }
  for (const s of all<HTMLSourceElement>("source", set)) s.remove();
  if (!newCar && !calm()) {
    // The old paint stays on top and melts away.
    const old = lit.cloneNode() as HTMLImageElement;
    old.removeAttribute("data-lit"); old.className = "lit old"; lit.after(old);
    old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, easing: "ease-out", fill: "forwards" }).finished.then(() => old.remove(), () => old.remove());
  }
  await Promise.all([showPicture(lit, src), showPicture(dark, night)]);
  if (mine !== turn) return;
  placeSpots();
  requestAnimationFrame(() => set.classList.remove("off"));
}
onMyCar((car, before) => { const next = lookOf(car), was = lookOf(before); if (next !== was) void park(shapeOfLook(next) !== shapeOfLook(was)); });
wide.addEventListener("change", () => void park(false));
placeSpots();
if (lookOf(myCar()) !== "creta-red") void park(true);

// 2. Touch a part and its answers open in one place, whether you touched the car or the word.
const answer = one("[data-answer]")!, tabs = all<HTMLButtonElement>(".part-tabs [data-part]"), spots = all("[data-part].spot");
let open = "";
function show(part: string, fromCar: boolean): void {
  open = part;
  answer.hidden = !part;
  studio.classList.toggle("asking", !!part);
  for (const t of tabs) { t.setAttribute("aria-selected", String(t.dataset.part === part)); t.tabIndex = !part || t.dataset.part === part ? 0 : -1; }
  for (const s of spots) s.classList.toggle("on", s.dataset.part === part);
  for (const l of all("[data-answer-for]", answer)) l.hidden = l.dataset.answerFor !== part;
  if (!part) return;
  answer.setAttribute("aria-labelledby", `tab-${part}`);
  if (!calm()) answer.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 200, easing: "ease-out" });
  tabs.find((t) => t.dataset.part === part)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  // On a phone the answers sit under the car: bring them into view without losing the car.
  if (fromCar && answer.getBoundingClientRect().bottom > innerHeight - 70) answer.scrollIntoView({ block: "end", behavior: calm() ? "auto" : "smooth" });
}
for (const s of spots) s.addEventListener("click", (e) => { e.preventDefault(); show(s.dataset.part!, true); });
for (const [i, t] of tabs.entries()) {
  t.addEventListener("click", () => show(open === t.dataset.part ? "" : t.dataset.part!, true));
  t.addEventListener("keydown", (e) => { const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!step) return; e.preventDefault(); const n = tabs[(i + step + tabs.length) % tabs.length]!; show(n.dataset.part!, false); n.focus(); });
}

// 3. All under one roof: point at a line and the picture beside it answers.
const view = one<HTMLImageElement>("[data-roof-view]");
for (const a of all("[data-roof]")) {
  const point = () => {
    if (!view || view.offsetParent === null) return;
    for (const b of all("[data-roof]")) b.classList.toggle("on", b === a);
    view.dataset.myPart = a.dataset.roof!;
    void showPicture(view, closeUp(lookOf(myCar()), a.dataset.roof as CarView));
  };
  a.addEventListener("pointerenter", point);
  a.addEventListener("focus", point);
}

// 4. A visit, step by step, on the phone you would hold.
const shot = one<HTMLImageElement>("[data-phone-shot]")!, steps = all<HTMLButtonElement>("[data-step]");
let at = 1;
function step(i: number): void {
  at = i;
  const s = VISIT_STEPS[i]!, look = lookOf(myCar());
  void showPicture(shot, s.shot === "hero" || s.shot === "dark" ? studioPicture(look, false, s.shot === "dark") : closeUp(look, s.shot));
  shot.classList.toggle("tall", s.shot === "hero" || s.shot === "dark");
  one("[data-phone-title]")!.textContent = s.screen;
  one("[data-phone-sub]")!.textContent = s.sub;
  one("[data-phone-meter]")!.style.transform = `scaleX(${s.done / 100})`;
  one("[data-phone-car]")!.textContent = `${myCar().make} ${myCar().model}`;
  for (const b of steps) { const n = Number(b.dataset.step); b.classList.toggle("done", n < i); if (n === i) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current"); }
}
for (const b of steps) b.addEventListener("click", () => step(Number(b.dataset.step)));
onMyCar(() => step(at));
step(1);

// 5. The doors: the sign on the building and the line below it are one thing.
const doors = all("[data-door]");
for (const d of doors) d.addEventListener("click", () => {
  const on = d.getAttribute("aria-pressed") !== "true";
  for (const x of doors) x.setAttribute("aria-pressed", String(on && x.dataset.door === d.dataset.door));
});
const now = openNow();
if (now) { const n = one("[data-open-now]")!; n.textContent = now.text; n.classList.toggle("yes", now.open); }
const today = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" })).getDay();
one(today === 0 ? "[data-hours=sunday]" : "[data-hours=week]")?.setAttribute("aria-current", "date");

// 6. What is on the shelf and on the lot today. Silent when the studio cannot be reached.
liveCars().then((cars) => { if (cars.length) one("[data-cars-line]")!.textContent = `${cars.length} ${cars.length === 1 ? "car" : "cars"} listed now`; }, () => undefined);
liveShelf().then((s) => { one("[data-shelf-line]")!.textContent = s.open && s.items.length ? `${s.items.length} ${s.items.length === 1 ? "thing" : "things"} on the shelf` : "Opening soon"; }, () => undefined);
