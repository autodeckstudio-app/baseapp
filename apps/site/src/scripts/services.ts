import { all, make, one } from "../lib/dom";
import { liveServices, type LiveService } from "../lib/live";
import { byPrice, productRow } from "../lib/rows";
import { PROTECTION_LEVELS, groupByBrand } from "../../../../packages/core/src/paint-protection";

// A service page: every product on today's menu, under the kind of work it belongs to.
/** Protection goes kind, brand, product: a brand with several products folds them under its name and lowest price. */
function byBrand(rows: LiveService[], kind: string | undefined): HTMLElement[] {
  const brands = groupByBrand(rows, (s) => s.brand);
  if (!PROTECTION_LEVELS.some((l) => l.kind === kind) || brands.length < 2) return rows.map(productRow);
  return brands.flatMap(({ name, products }) => {
    if (!name || products.length < 2) return products.map(productRow);
    const fold = make("details", "brand"), head = make("summary", "opt"), what = make("span", "what"), low = products[0]!;
    what.append(make("h3", "", name), make("p", "", `${products.length} products`));
    head.append(what, make("b", "", low.amount === null ? "" : low.price.startsWith("From ") ? low.price : `From ${low.price}`), make("i", "fold"));
    fold.append(head, ...products.map(productRow));
    return [fold];
  });
}
async function fill(): Promise<void> {
  const list = await liveServices();
  for (const box of all("[data-kinds] [data-kind]")) {
    const rows = list.filter((s) => s.kind === box.dataset.kind).sort(byPrice), items = byBrand(rows, box.dataset.kind), shelf = one("[data-products]", box)!;
    shelf.replaceChildren(...items);
    // A long list starts with five; the rest is one press away.
    if (items.length > 7) {
      for (const i of items.slice(5)) i.hidden = true;
      const more = make("button", "line more", `Show all ${items.length}`);
      more.type = "button";
      more.addEventListener("click", () => { for (const i of items) i.hidden = false; more.remove(); one("a, summary", items[5])?.focus(); });
      shelf.append(more);
    }
    one("[data-ask]", box)!.hidden = rows.length > 0;
  }
}
// Without the menu the page still says what each kind is for, and its link opens the menu in the app.
fill().catch(() => undefined);
function openNamed(): void { const d = location.hash && document.getElementById(location.hash.slice(1)); if (d instanceof HTMLDetailsElement) { d.open = true; d.scrollIntoView({ block: "start" }); } }
openNamed();
addEventListener("hashchange", openNamed);
