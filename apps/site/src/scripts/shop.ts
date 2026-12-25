import { all, make, one } from "../lib/dom";
import { appLink } from "../lib/links";
import { liveShelf, type ShelfItem } from "../lib/live";
import { carForApp, myCar } from "../lib/my-car";

// The shelf fills itself from Office. Until something is on it, the page says so.
const page = one("[data-shelf]")!, items = one("[data-items]")!, filters = one("[data-departments]")!, box = one<HTMLDialogElement>("#item")!;

function open(p: ShelfItem): void {
  one("[data-item-name]")!.textContent = p.name;
  one("[data-item-blurb]")!.textContent = p.blurb;
  one("[data-item-tile]")!.dataset.material = p.department;
  one("[data-item-price]")!.textContent = p.price;
  one("[data-item-variants]")!.replaceChildren(...p.variants.map((v) => make("li", v.soldOut ? "gone" : "", v.soldOut ? `${v.label}, sold out` : v.label)));
  const facts = [...p.facts, ...(p.fitted ? [{ label: "Fitting", value: "At the studio, included in the price" }] : []), ...(p.limited ? [{ label: "Made", value: `Only ${p.limited}` }] : [])];
  one("[data-item-facts]")!.replaceChildren(...facts.map((f) => { const d = make("div"); d.append(make("dt", "", f.label), make("dd", "", f.value)); return d; }));
  const order = one<HTMLAnchorElement>("[data-item-order]")!;
  order.href = appLink(`/store/${encodeURIComponent(p.id)}`, carForApp(myCar()));
  order.textContent = p.soldOut ? "See it in the app" : "Order in the app";
  if (!box.open) box.showModal();
}
function card(p: ShelfItem): HTMLElement {
  const b = make("button", "shelf-item"), tile = make("span", "tile"), words = make("span", "shelf-words");
  b.type = "button";
  tile.dataset.material = p.department;
  words.append(make("strong", "", p.name), make("small", "", p.soldOut ? "Sold out" : p.fitted ? "Fitted at the studio" : p.department));
  b.append(tile, words, make("b", "", p.price));
  b.addEventListener("click", () => { history.replaceState(null, "", `#${p.id}`); open(p); });
  return b;
}
box.addEventListener("close", () => history.replaceState(null, "", location.pathname));

liveShelf().then(({ open: isOpen, items: list }) => {
  if (!isOpen || !list.length) return;
  page.classList.add("stocked");
  one("[data-shelf-note]")!.hidden = true;
  const draw = (d: string) => {
    items.replaceChildren(...list.filter((p) => !d || p.department === d).map(card));
    for (const b of all("button", filters)) b.setAttribute("aria-pressed", String(b.dataset.d === d));
  };
  const names = [...new Set(list.map((p) => p.department))];
  if (names.length > 1) {
    filters.hidden = false;
    filters.replaceChildren(...["", ...names].map((d) => { const b = make("button", "", d || "Everything"); b.type = "button"; b.dataset.d = d; b.addEventListener("click", () => draw(d)); return b; }));
  }
  draw("");
  const named = list.find((p) => `#${p.id}` === location.hash);
  if (named) open(named);
}).catch(() => undefined);
