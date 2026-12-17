import { httpsCallable } from "firebase/functions";
import type { InventoryItem, InventoryTxn } from "@autodeck/core";
import { functions } from "./firebase";

// Materials used on a job. The floor only records stock going out (USAGE or WASTAGE) through the
// existing recordInventoryTxn callable; the server keeps the stock count and the audit log.

export type MaterialUse = { itemId: string; name: string; unit: string; qty: number; wasted: boolean; at: string };

export const UNIT_LABEL: Record<string, string> = { ML: "ml", FT: "ft", PCS: "pcs", GM: "g" };

export async function listMaterials(studioId: string): Promise<InventoryItem[]> {
  const res = await httpsCallable<{ studioId: string }, { items: InventoryItem[] }>(functions, "listInventoryItems")({ studioId });
  return [...res.data.items].sort((a, b) => a.name.localeCompare(b.name));
}

/** What was taken out for this job, newest first, from the studio's recent stock log. */
export function usesForJob(txns: InventoryTxn[], items: InventoryItem[], jobId: string): MaterialUse[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  return txns
    .filter((t) => t.refType === "job" && t.refId === jobId && (t.type === "USAGE" || t.type === "WASTAGE") && t.qtyDelta < 0)
    .map((t) => ({ itemId: t.itemId, name: byId.get(t.itemId)?.name ?? "Removed item", unit: byId.get(t.itemId)?.unit ?? "", qty: -t.qtyDelta, wasted: t.type === "WASTAGE", at: t.createdAt }));
}

export async function listJobUses(studioId: string, items: InventoryItem[], jobId: string): Promise<MaterialUse[]> {
  const res = await httpsCallable<{ studioId: string }, { txns: InventoryTxn[] }>(functions, "listInventoryTxns")({ studioId });
  return usesForJob(res.data.txns, items, jobId);
}

/** Parses what staff typed. Positive, at most 2 decimals, below a sane ceiling. */
export function parseQty(raw: string): number | null {
  const s = raw.trim().replace(",", ".");
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}

export async function recordUse(input: { itemId: string; qty: number; jobId: string; wasted: boolean }): Promise<number> {
  const res = await httpsCallable<
    { itemId: string; type: "USAGE" | "WASTAGE"; qtyDelta: number; refType: "job"; refId: string },
    { stockQty: number }
  >(functions, "recordInventoryTxn")({ itemId: input.itemId, type: input.wasted ? "WASTAGE" : "USAGE", qtyDelta: -input.qty, refType: "job", refId: input.jobId });
  return res.data.stockQty;
}
