import { all, make, icon, one } from "../lib/dom";
import { appLink } from "../lib/links";
import { liveServices, type LiveService } from "../lib/live";
import { carForApp, myCar, onMyCar } from "../lib/my-car";
import { correctedQuery } from "../../../../packages/core/src/forgiving-search";
import { PROTECTION_LEVELS, groupByBrand } from "../../../../packages/core/src/paint-protection";
import { SERVICE_WORDS } from "../../../../packages/core/src/service-words";
import type { ServiceKind } from "../../../../packages/core/src/service-map";

// A service page: every product on today's menu, under the kind of work it belongs to.
const kinds = one("[data-kinds]");
function product(s: LiveService): HTMLElement {
  const li = make("li"), a = make("a", "line"), words = make("span");
  words.append(make("strong", "", s.name));
  if (s.supply) words.append(make("small", "", s.supply === "stock" ? "In stock, ready for your car" : "We order this for your car"));
  if (s.points.length) words.append(make("small", "", s.points.slice(0, 4).join(", ")));
  a.dataset.app = `/catalogue/${encodeURIComponent(s.id)}`;
  a.href = appLink(a.dataset.app, carForApp(myCar()));
  a.append(words, make("b", "", s.amount === null ? "After a look" : s.price), icon("proceed"));
  li.append(a);
  return li;
}
/** Protection goes kind, brand, product: a brand with several products folds them under its name and lowest price. */
function byBrand(rows: LiveService[], kind: string | undefined): HTMLElement[] {
  const brands = groupByBrand(rows, (s) => s.brand);
  if (!PROTECTION_LEVELS.some((l) => l.kind === kind) || brands.length < 2) return rows.map(product);
  return brands.flatMap(({ name, products }) => {
    if (!name || products.length < 2) return products.map(product);
    const li = make("li"), fold = make("details", "brand"), head = make("summary", "line"), words = make("span"), list = make("ul"), low = products[0]!;
    words.append(make("strong", "", name), make("small", "", `${products.length} products`));
    head.append(words, make("b", "", low.amount === null ? "After a look" : low.price.startsWith("From ") ? low.price : `From ${low.price}`), make("i", "fold"));
    list.append(...products.map(product));
    fold.append(head, list);
    li.append(fold);
    return [li];
  });
}
async function fill(): Promise<void> {
  if (!kinds) return;
  try {
    const list = await liveServices();
    for (const box of all("[data-kind]", kinds)) {
      const rows = list.filter((s) => s.kind === box.dataset.kind).sort((a, b) => (a.amount ?? Infinity) - (b.amount ?? Infinity));
      const items = byBrand(rows, box.dataset.kind), shelf = one("[data-products]", box)!;
      shelf.replaceChildren(...items);
      // A long list starts with five; the rest is one press away.
      if (items.length > 7) {
        for (const i of items.slice(5)) i.hidden = true;
        const li = make("li"), more = make("button", "line more", `Show all ${items.length}`);
        more.type = "button";
        more.addEventListener("click", () => { for (const i of items) i.hidden = false; li.remove(); one("a", items[5])?.focus(); });
        li.append(more);
        shelf.append(li);
      }
      one("[data-ask]", box)!.hidden = rows.length > 0;
    }
  } catch { /* the page still says what each kind is for, and its link opens the menu in the app */ }
}
void fill();
onMyCar(() => { for (const a of all<HTMLAnchorElement>("[data-products] [data-app]")) a.href = appLink(a.dataset.app!, carForApp(myCar())); });
function openNamed(): void { const d = location.hash && document.getElementById(location.hash.slice(1)); if (d instanceof HTMLDetailsElement) { d.open = true; d.scrollIntoView({ block: "start" }); } }
openNamed();
addEventListener("hashchange", openNamed);

// The menu: search by what you notice, not by our names for it.
const SAID: Partial<Record<ServiceKind, string>> = {
  film: "stone chip scratch ppf new car highway", "sprayed-film": "pps spray scratch chip", "film-coating": "ppf film care", underbody: "rust underbody rain mud",
  ppc: "ppc thick coating scratch swirl shine", ceramic: "ceramic shine dirt dust dull water marks graphene", glass: "rain wiper windscreen windshield glass water", wheels: "brake dust alloy rim wheel", leather: "leather seat spill", fabric: "fabric seat stain spill", sealant: "wax shine sealant", "top-up": "maintenance coating booster",
  "full-detail": "inside outside detail full new sell", inside: "smell dirty stain seat vent interior cabin vacuum dust", lights: "headlight cloudy yellow night light", trim: "black plastic faded trim", tyres: "tyre tire grey black",
  wash: "wash dust mud clean foam vacuum", repair: "repair noise sound warning light battery ac cooling alignment tyre brake service engine check", "colour-film": "colour color change ppf matte", wrap: "wrap vinyl colour", tint: "sun heat hot tint window film glare",
};
const search = one<HTMLInputElement>("[data-menu-search]"), note = one("[data-menu-note]");
if (search && note) {
  const rows = all("[data-menu] [data-kind]"), text = (k: string) => { const w = SERVICE_WORDS[k as ServiceKind]; return `${w.name} ${w.why} ${SAID[k as ServiceKind] ?? ""}`.toLowerCase(); };
  const words = [...new Set(rows.flatMap((r) => text(r.dataset.kind!).split(/[^a-z]+/)).filter((w) => w.length > 2))];
  search.addEventListener("input", () => {
    let q = search.value.trim().toLowerCase(), said = "";
    const match = (r: HTMLElement) => q.split(/\s+/).some((w) => w.length > 1 && text(r.dataset.kind!).includes(w));
    if (q && !rows.some(match)) { const better = correctedQuery(q, words); if (better) { q = better; said = `Showing results for ${better}`; } }
    const any = !q || rows.some(match);
    for (const r of rows) r.classList.toggle("away", !!q && any && !match(r));
    for (const a of all("[data-area]")) a.classList.toggle("away", !!q && any && !all("[data-kind]:not(.away)", a).length);
    note.textContent = any ? said : "Nothing by that name. Here is everything we do.";
  });
}
