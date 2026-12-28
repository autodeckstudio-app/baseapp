import { all, calm, one } from "../lib/dom";
import { liveServices } from "../lib/live";
import { setMyCar } from "../lib/my-car";
import { byPrice, productRow } from "../lib/rows";

// 1. Your car, one tap. The full list of cars is behind "Another car".
for (const b of all("[data-model]")) b.addEventListener("click", () => setMyCar({ make: b.dataset.make!, model: b.dataset.model!, picked: true, ...(b.dataset.year ? { year: Number(b.dataset.year) } : {}) }));

// 2. What it needs. A computer always has one part open; a phone opens the part you touch, right where it is.
const wide = matchMedia("(min-width: 800px)"), need = one("[data-need]")!, items = all(".item", need);
let open = -1;
function show(i: number): void {
  open = i;
  for (const [k, item] of items.entries()) { item.classList.toggle("on", k === i); one(".pane", item)!.setAttribute("aria-expanded", String(k === i)); }
  need.style.setProperty("--columns", items.map((_, k) => (k === i ? "minmax(0,3.6fr)" : "minmax(0,1fr)")).join(" "));
}
for (const [i, item] of items.entries()) one(".pane", item)!.addEventListener("click", () => {
  if (wide.matches) { show(i); return; }
  show(open === i ? -1 : i);
  if (open === i) setTimeout(() => { const r = item.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight - 76) scrollTo({ top: scrollY + r.top - 20, behavior: calm() ? "auto" : "smooth" }); }, 520);
});
show(wide.matches ? 0 : -1);
wide.addEventListener("change", () => show(wide.matches ? Math.max(open, 0) : open));

// Today's washes, by name and price.
liveServices().then((list) => {
  for (const box of all("[data-menu-of]", need)) {
    const rows = list.filter((s) => s.kind === box.dataset.menuOf).sort(byPrice);
    if (rows.length) box.replaceChildren(...rows.slice(0, 6).map(productRow));
  }
}).catch(() => undefined);

// 3. The paint changes as you scroll through it.
const story = one("[data-paint-story]")!, pin = one(".pin", story)!;
let due = 0;
function wipe(): void {
  due = 0;
  const r = story.getBoundingClientRect(), v = Math.min(1, Math.max(0, (-r.top / (r.height - innerHeight) - 0.18) / 0.5));
  pin.style.setProperty("--p", v.toFixed(4));
  pin.classList.toggle("done", v > 0.55);
}
addEventListener("scroll", () => { due ||= requestAnimationFrame(wipe); }, { passive: true });
addEventListener("resize", wipe);
wipe();
