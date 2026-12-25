// On every page: your car, the links that carry it into the app, and live starting prices.
import { all, one } from "../lib/dom";
import { appLink } from "../lib/links";
import { liveServices, startsAt } from "../lib/live";
import { carForApp, lookOf, myCar, onMyCar, setMyCar } from "../lib/my-car";
import { closeUp, showPicture, sidePicture, type CarView } from "../lib/pictures";
import type { CarPaint } from "../../../../packages/core/src/car-colours";
import type { ServiceKind } from "../../../../packages/core/src/service-map";

function dress(): void {
  const car = myCar(), look = lookOf(car), name = `${car.make} ${car.model}`;
  for (const i of all<HTMLImageElement>("[data-my-side]")) void showPicture(i, sidePicture(look));
  for (const i of all<HTMLImageElement>("[data-my-part]")) void showPicture(i, closeUp(look, i.dataset.myPart as CarView));
  for (const n of all("[data-car-name]")) n.textContent = car.picked ? name : "Pick your car";
  for (const n of all("[data-car-hint]")) n.textContent = car.picked ? "Your car" : `Showing a ${car.model}`;
  for (const n of all("[data-car-go]")) n.textContent = car.picked ? "Change" : "Pick";
  for (const b of all<HTMLButtonElement>("[data-paint]")) b.setAttribute("aria-pressed", String(b.dataset.paint === car.paint));
  for (const a of all<HTMLAnchorElement>("[data-app]")) a.href = appLink(a.dataset.app!, carForApp(car));
}
onMyCar(dress);
dress();
for (const b of all<HTMLButtonElement>("[data-paint]")) b.addEventListener("click", () => setMyCar({ paint: b.dataset.paint as CarPaint }));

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

/** Fills every "from" price on the page. When the menu cannot be read the place stays empty: no price is better than a wrong one. */
const spots = all("[data-starts]");
if (spots.length) liveServices().then((list) => {
  for (const s of spots) {
    s.textContent = startsAt(list, ...(s.dataset.starts!.split(" ") as ServiceKind[]));
    // Work that is not on the menu today is not offered here either.
    const row = s.closest<HTMLElement>("[data-kind]");
    if (row && list.length && !list.some((x) => x.kind === s.dataset.starts)) row.hidden = true;
  }
}).catch(() => undefined);



