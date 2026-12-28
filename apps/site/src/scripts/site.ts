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

/** Fills every price on the page. When the menu cannot be read the place stays empty: no price is better than a wrong one. */
const spots = all("[data-starts]");
if (spots.length) liveServices().then((list) => {
  for (const s of spots) {
    const text = startsAt(list, ...(s.dataset.starts!.split(" ") as ServiceKind[])), row = s.closest<HTMLElement>("[data-kind]"), go = row && one("[data-go]", row);
    s.textContent = text.includes("\u20B9") ? text : "";
    if (go && s.textContent) go.textContent = "Book";
    // Work that is not on the menu today is not offered here either.
    if (row && list.length && !text && row.parentElement!.childElementCount > 1) row.hidden = true;
  }
}).catch(() => undefined);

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
