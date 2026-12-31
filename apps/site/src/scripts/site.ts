// On every page: your car, the links that carry it into the app, live starting prices, and the clips.
import { all, calm, one } from "../lib/dom";
import { appLink } from "../lib/links";
import { liveServices, startsAt } from "../lib/live";
import { carForApp, lookOf, myCar, onMyCar, setMyCar, type MyCar } from "../lib/my-car";
import { showPicture, sidePicture } from "../lib/pictures";
import type { CarPaint } from "../../../../packages/core/src/car-colours";
import type { ServiceKind } from "../../../../packages/core/src/service-map";

function dress(car: MyCar, before?: MyCar): void {
  const src = sidePicture(lookOf(car));
  for (const i of all<HTMLImageElement>("[data-my-side]")) void showPicture(i, src).then((came) => {
    if (came && before && before.model !== car.model && !calm()) i.animate([{ transform: "translateX(14%)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 520, easing: "cubic-bezier(.2,.8,.2,1)" });
  });
  for (const n of all("[data-car-word]")) n.textContent = car.picked ? car.model : "car";
  for (const b of all("[data-model]")) b.setAttribute("aria-pressed", String(car.picked && b.dataset.model === car.model));
  for (const b of all("[data-paint]")) b.setAttribute("aria-pressed", String(b.dataset.paint === car.paint));
  for (const a of all<HTMLAnchorElement>("[data-app]")) a.href = appLink(a.dataset.app!, carForApp(car));
}
onMyCar(dress);
dress(myCar());
for (const b of all("[data-paint]")) b.addEventListener("click", () => setMyCar({ paint: b.dataset.paint as CarPaint }));

// The list of cars is long, so it loads when somebody reaches for it.
const picker = one<HTMLDialogElement>("#car-picker")!;
for (const b of all("[data-pick-car]")) {
  const load = () => import("./car-picker");
  b.addEventListener("pointerenter", load, { once: true });
  b.addEventListener("click", () => { picker.showModal(); void load().then((m) => m.openPicker(picker)); });
}
for (const d of all<HTMLDialogElement>("dialog")) {
  one("[data-close]", d)?.addEventListener("click", () => d.close());
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
}

/** Prices are read live. Never show a guessed number, or leave someone with a blank price. */
const spots = all("[data-starts]"), retries = all<HTMLButtonElement>("[data-price-retry]");
let readingPrices = false;
async function fillPrices(fresh = false): Promise<void> {
  if (!spots.length || readingPrices) return;
  readingPrices = true;
  for (const s of spots) { s.textContent = "Checking price"; s.dataset.priceState = "fallback"; }
  for (const b of retries) b.hidden = true;
  try {
    const list = await liveServices(fresh);
    for (const s of spots) {
      const text = startsAt(list, ...(s.dataset.starts!.split(" ") as ServiceKind[])), row = s.closest<HTMLElement>("[data-kind]"), go = row && one("[data-go]", row);
      const quoted = text.includes("\u20B9");
      s.textContent = text || "Check in app";
      s.dataset.priceState = quoted ? "price" : "fallback";
      if (go) go.textContent = quoted ? "Book" : "Get price";
      // A successful refresh may restore a row that used to be absent.
      if (row) row.hidden = Boolean(list.length && !text && row.parentElement && row.parentElement.childElementCount > 1);
    }
  } catch {
    for (const s of spots) { s.textContent = "Check in app"; s.dataset.priceState = "fallback"; }
    for (const b of retries) b.hidden = false;
  } finally { readingPrices = false; }
}
for (const b of retries) b.addEventListener("click", () => void fillPrices(true));
void fillPrices();

// The comparison: a phone reads one protection at a time.
for (const c of all("[data-compare]")) for (const b of all("[data-way]", c)) b.addEventListener("click", () => {
  for (const x of all("[data-way]", c)) x.setAttribute("aria-pressed", String(x === b));
  for (const cell of all("[data-of]", c)) cell.classList.toggle("on", cell.dataset.of === b.dataset.way);
});

// Clips play while you look at them. With less motion or data saving on, the still picture stays.
const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData, clips = all<HTMLVideoElement>("[data-clip]");
if (clips.length && !calm() && !saving) {
  const seen = new IntersectionObserver((list) => {
    for (const { target, isIntersecting } of list) {
      const v = target as HTMLVideoElement;
      if (!isIntersecting) { v.pause(); continue; }
      if (!v.src) v.src = v.dataset.clip!;
      v.play().catch(() => undefined);
    }
  }, { threshold: 0.35 });
  for (const c of clips) seen.observe(c);
}
