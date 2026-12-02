// Owner bay layout (2 Dec 2026): 2 wash, 3 protection, 3 garage. "general" stays the stored type; it is shown as Garage.
// Pure planner so the one-off script can be tested. It only renames or adds bays: it never retypes or deactivates
// one, because those need the capacity guard in upsertBay.
import type { Bay, BayType } from "@autodeck/core";

export const OWNER_BAY_LAYOUT: Record<BayType, number> = { wash: 2, protection: 3, general: 3 };
const NAME: Record<BayType, string> = { wash: "Wash Bay", protection: "Protection Bay", general: "Garage Bay" };

export type BayChange =
  | { kind: "rename"; bayId: string; from: string; to: string }
  | { kind: "add"; bay: Bay }
  | { kind: "extra"; bayType: BayType; active: number; target: number };

export function planBayLayout(bays: Bay[], tenantId: string, studioId: string, layout = OWNER_BAY_LAYOUT): { bays: Bay[]; changes: BayChange[] } {
  const next = bays.map((b) => ({ ...b }));
  const changes: BayChange[] = [];
  const names = new Set(next.map((b) => b.name.trim().toLowerCase()));
  const ids = new Set(next.map((b) => b.id));
  for (const b of next) {
    const m = /^general\s+bay\s*(\d+)$/i.exec(b.name.trim());
    if (b.bayType === "general" && m) {
      const to = `Garage Bay ${m[1]}`;
      if (!names.has(to.toLowerCase())) { changes.push({ kind: "rename", bayId: b.id, from: b.name, to }); names.add(to.toLowerCase()); b.name = to; }
    }
  }
  for (const type of Object.keys(layout) as BayType[]) {
    const target = layout[type];
    let active = next.filter((b) => b.bayType === type && b.active).length;
    if (active > target) changes.push({ kind: "extra", bayType: type, active, target });
    for (let n = 1; active < target; n++) {
      const name = `${NAME[type]} ${n}`;
      if (names.has(name.toLowerCase())) continue;
      let id = `bay-${type}-${n}`;
      for (let k = 2; ids.has(id); k++) id = `bay-${type}-${n}-${k}`;
      const bay: Bay = { id, tenantId, studioId, name, bayType: type, active: true };
      next.push(bay); ids.add(id); names.add(name.toLowerCase()); active++;
      changes.push({ kind: "add", bay });
    }
  }
  return { bays: next, changes };
}
