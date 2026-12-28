// One product from the studio's menu as a line you can book, the same on Home and on the service pages.
import { make } from "./dom";
import { appLink } from "./links";
import type { LiveService } from "./live";
import { carForApp, myCar } from "./my-car";

export function productRow(s: LiveService): HTMLElement {
  const row = make("div", "opt"), what = make("div", "what"), cost = make("span", "cost"), go = make("a", "go");
  what.append(make("h3", "", s.name));
  if (s.points.length) what.append(make("p", "", s.points.slice(0, 3).join(", ")));
  if (s.supply) what.append(make("p", "", s.supply === "stock" ? "In stock, ready for your car" : "We order this for your car"));
  go.dataset.app = `/catalogue/${encodeURIComponent(s.id)}`;
  go.href = appLink(go.dataset.app, carForApp(myCar()));
  go.append(s.amount === null ? "Get price" : "Book", make("span", "sr", ` ${s.name}`));
  if (s.amount !== null) cost.append(make("b", "", s.price));
  cost.append(go);
  row.append(what, cost);
  return row;
}
export const byPrice = (a: LiveService, b: LiveService): number => (a.amount ?? Infinity) - (b.amount ?? Infinity);
