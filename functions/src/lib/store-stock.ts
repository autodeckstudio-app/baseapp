// Stock for store items. Each size or colour is one inventoryItems record, so the workshop, the store
// and the counter count from the same shelf. An order in progress holds units; the count goes down only
// when the buyer gets the goods, and every change to the count writes an inventoryTxns line.
import { HttpsError } from "firebase-functions/v2/https";
import type { DocumentReference, Firestore, Transaction } from "firebase-admin/firestore";
import type { InventoryItem, InventoryTxn, StoreProduct } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";

export interface StockUnit { productId: string; variantId: string }

export function storeItemId(u: StockUnit): string {
  return `store_${u.productId}__${u.variantId}`;
}

const free = (i: InventoryItem) => Math.max(0, i.stockQty - (i.heldQty ?? 0));

/** Fill each variant's counts from the ledger. Customers get only what is free to sell. */
export function withStock(products: StoreProduct[], items: Map<string, InventoryItem>, staff = false): StoreProduct[] {
  return products.map((p) => ({
    ...p,
    variants: p.variants.map((v) => {
      const i = items.get(storeItemId({ productId: p.id, variantId: v.id }));
      return {
        id: v.id, label: v.label, stock: i ? free(i) : 0,
        ...(staff ? { onHand: i?.stockQty ?? 0, held: i?.heldQty ?? 0, sku: i?.sku ?? "", barcode: i?.barcode ?? null } : {}),
      };
    }),
  }));
}

export async function readStoreItems(db: Firestore, tenantId: string): Promise<Map<string, InventoryItem>> {
  const snap = await db.collection(COLLECTIONS.inventoryItems()).where("tenantId", "==", tenantId).where("category", "==", "RETAIL").get();
  return new Map(snap.docs.map((d) => [d.id, d.data() as InventoryItem]));
}

/** The stock lines of one transaction: read first, change in memory, write once. */
export class StockBook {
  private moves: { id: string; type: "SALE" | "RETURN"; qtyDelta: number }[] = [];
  private changed = new Set<string>();
  private constructor(private readonly refs: Map<string, DocumentReference>, readonly items: Map<string, InventoryItem>) {}

  static async read(tx: Transaction, db: Firestore, tenantId: string, units: StockUnit[]): Promise<StockBook> {
    const refs = new Map([...new Set(units.map(storeItemId))].map((id) => [id, db.collection(COLLECTIONS.inventoryItems()).doc(id)]));
    const items = new Map<string, InventoryItem>();
    if (refs.size) for (const s of await tx.getAll(...refs.values())) {
      const item = s.data() as InventoryItem | undefined;
      if (item && item.tenantId === tenantId) items.set(s.id, { ...item });
    }
    return new StockBook(refs, items);
  }

  private item(u: StockUnit): InventoryItem {
    const i = this.items.get(storeItemId(u));
    if (!i) throw new HttpsError("failed-precondition", "This item has no stock record. Save it again in Store.");
    this.changed.add(storeItemId(u));
    return i;
  }

  hold(u: StockUnit, qty: number): void {
    const i = this.item(u);
    if (free(i) < qty) throw new HttpsError("failed-precondition", `${i.name} just sold out.`);
    i.heldQty = (i.heldQty ?? 0) + qty;
  }

  release(u: StockUnit, qty: number): void {
    const i = this.item(u);
    i.heldQty = Math.max(0, (i.heldQty ?? 0) - qty);
  }

  /** The buyer takes the goods. `held` when an order was already holding them. */
  sell(u: StockUnit, qty: number, held: boolean): void {
    const i = this.item(u);
    if ((held ? i.stockQty : free(i)) < qty) throw new HttpsError("failed-precondition", `Only ${held ? i.stockQty : free(i)} of ${i.name} in stock. Count it in Stock first.`);
    if (held) this.release(u, qty);
    i.stockQty -= qty;
    this.moves.push({ id: storeItemId(u), type: "SALE", qtyDelta: -qty });
  }

  /** Unused goods go back on the shelf. */
  takeBack(u: StockUnit, qty: number): void {
    this.item(u).stockQty += qty;
    this.moves.push({ id: storeItemId(u), type: "RETURN", qtyDelta: qty });
  }

  write(tx: Transaction, db: Firestore, o: { orderId: string; note: string; uid: string; now: string }): void {
    for (const id of this.changed) {
      const i = this.items.get(id)!;
      tx.update(this.refs.get(id)!, { stockQty: i.stockQty, heldQty: i.heldQty ?? 0, updatedAt: o.now });
    }
    for (const m of this.moves) {
      const i = this.items.get(m.id)!;
      const ref = db.collection(COLLECTIONS.inventoryTxns()).doc();
      const row: InventoryTxn = {
        id: ref.id, tenantId: i.tenantId, studioId: i.studioId, itemId: m.id, type: m.type, qtyDelta: m.qtyDelta,
        refType: "storeOrder", refId: o.orderId, notes: o.note, createdBy: o.uid, createdAt: o.now,
      };
      tx.set(ref, row);
    }
  }
}
