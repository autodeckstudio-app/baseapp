// What happens when a customer, the team or the office adds one more service to a visit. One answer for every screen:
// it goes in, it takes the place of another, it is already inside something chosen, or one service does it all.
import { visitClash } from "./service-bundles.js";
import { includedWork, oneServiceForAll } from "./service-includes.js";
import { samePlace, serviceKind } from "./service-map.js";
import type { Service } from "./types/service.js";

export type ChoiceService = Pick<Service, "id" | "name" | "category" | "customerMenu" | "description" | "basePrice"> &
  Partial<Pick<Service, "includesExteriorWash" | "standaloneExteriorWash">>;
export type VisitChoice<S> =
  /** In. `removed` came out because the new service does that work or takes that place; `text` says so. */
  | { kind: "added"; services: S[]; removed: S[]; text: string | null }
  /** Nothing changes: something already chosen does this work. */
  | { kind: "inside"; services: S[]; by: S; text: string }
  /** `better` does all of `instead` in one, for about the same, or as the next one up when they cannot be booked together. The customer decides. */
  | { kind: "swap"; services: S[]; better: S; instead: S[]; text: string }
  /** Two different kinds of work that cannot share a visit. The customer decides. */
  | { kind: "choose"; services: S[]; text: string };

export function addToVisit<S extends ChoiceService>(chosen: readonly S[], next: S, menu: readonly S[]): VisitChoice<S> {
  const services = [...chosen];
  if (chosen.some((s) => s.id === next.id)) return { kind: "added", services, removed: [], text: null };
  const removed: S[] = [], notes: string[] = [];
  let rest = [...chosen];
  const drop = (s: S, text: string) => { rest = rest.filter((x) => x.id !== s.id); removed.push(s); notes.push(text); };

  for (;;) {
    const inside = rest.map((s) => includedWork([s, next])).find((x) => x !== null);
    if (inside && inside.big.id === next.id) { drop(inside.small, inside.text); continue; }
    if (inside) return { kind: "inside", services, by: inside.big, text: inside.text };
    // The same place and the same sort of work (one ceramic for another): the new one takes over.
    const other = rest.find((s) => s.category === next.category && samePlace([s, next]));
    if (other) { drop(other, `${next.name} takes the place of ${other.name}.`); continue; }
    break;
  }
  const text = visitClash([...rest, next]);
  // Two washing services can be one bigger one, whether or not they are allowed side by side.
  const parts = [...rest, next].filter((s) => s.category === "washing");
  // Regular Wash with Vacuum & Polish is really the Wash & Wax: they cannot share a visit, so the next one up may cost more.
  const kinds = parts.map(serviceKind), washAndInside = text !== null && kinds.includes("wash") && kinds.includes("inside");
  const better = oneServiceForAll(parts, menu, washAndInside ? 2 : undefined);
  if (better && !visitClash([...rest.filter((s) => !parts.includes(s)), better]))
    return { kind: "swap", services, better, instead: parts, text: `${better.name} does all of this in one.` };
  if (!text) return { kind: "added", services: [...rest, next], removed, text: notes.join(" ") || null };
  // Two outside washes: the later pick is the one wanted. An inside clean never pushes a wash out.
  const wash = rest.find((s) => serviceKind(s) === "wash" && serviceKind(next) === "wash" && visitClash([s, next]) === text);
  if (wash) {
    const left = rest.filter((s) => s.id !== wash.id);
    if (!visitClash([...left, next])) return { kind: "added", services: [...left, next], removed: [...removed, wash], text: [...notes, `${next.name} takes the place of ${wash.name}.`].join(" ") };
  }
  return { kind: "choose", services, text };
}
