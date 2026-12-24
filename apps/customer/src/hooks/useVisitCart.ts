// The visit being put together: what is in it, and one place that adds, removes and explains.
import { useMemo, useState } from "react";
import type { Service } from "@autodeck/core";
import { serviceSelection } from "../lib/booking-selection";
import { cartSelectionState, isCartEligible, toggleCartService, type CartToggle } from "../lib/service-cart";
import { useServiceSelection } from "./useServiceSelection";

export interface VisitCart {
  ids: readonly string[];
  state: ReturnType<typeof cartSelectionState>;
  /** One sentence when the visit has something to say about the last tap. */
  note: string | null;
  /** One service that does the work of several, offered and never forced. */
  swap: CartToggle["swap"] | null;
  can: (s: Service) => boolean;
  has: (id: string) => boolean;
  toggle: (s: Service) => boolean;
  takeSwap: () => void;
  remove: (id: string) => void;
  hush: () => void;
}

export function useVisitCart(menu: readonly Service[]): VisitCart {
  const { ids, scope } = useServiceSelection();
  const [say, setSay] = useState<{ note: string | null; swap: CartToggle["swap"] | null }>({ note: null, swap: null });
  const state = useMemo(() => cartSelectionState(menu, ids), [menu, ids]);
  const flip = (id: string) => serviceSelection.toggle(scope, id);
  const remove = (id: string) => { if (serviceSelection.read(scope).includes(id)) flip(id); };
  const toggle = (s: Service): boolean => {
    const done = toggleCartService(s, menu, { ids: serviceSelection.read(scope), toggle: flip });
    const replaced = done.replacedIds.map((id) => menu.find((x) => x.id === id)?.name ?? "the earlier choice").join(", ");
    setSay({ note: done.error ?? done.note ?? (replaced ? `Replaces ${replaced}.` : null), swap: done.swap ?? null });
    return done.ok;
  };
  return {
    ids, state, note: say.note, swap: say.swap, can: isCartEligible, has: (id) => ids.includes(id), toggle, remove,
    takeSwap: () => { const s = say.swap; if (!s) return; s.instead.forEach((x) => remove(x.id)); if (!serviceSelection.read(scope).includes(s.better.id)) toggle(s.better); setSay({ note: null, swap: null }); },
    hush: () => setSay({ note: null, swap: null }),
  };
}
