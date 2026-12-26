// The shelf of products we buy from vendors (core/product-order.ts), counted in cars. One record per service that has one.
// A booking keeps one car's worth for itself. It leaves the shelf when the work starts and goes back by itself when the
// booking ends. Customers only ever learn "in stock" or "we order this", from productSupply.
import type { DocumentReference, Firestore, Transaction } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";
import { freeCars, isBiggerService, supplyOf, type Booking, type ProductStock, type Supply } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";

/** Only bigger work uses a product we buy for one car. A wash never reads the shelf. */
export const mayUseProduct = (s: { category?: string | null }): boolean => isBiggerService(s.category);

/** Read first, change in memory, write once. */
export class Shelf {
  private readonly changed = new Set<string>();
  private readonly resold: { serviceId: string; bookingId: string }[] = [];
  private constructor(private readonly db: Firestore, private readonly tenantId: string, private readonly rows: Map<string, { ref: DocumentReference; was: Supply; row: ProductStock }>) {}

  static async read(tx: Transaction, db: Firestore, tenantId: string, serviceIds: readonly string[]): Promise<Shelf> {
    const rows = new Map<string, { ref: DocumentReference; was: Supply; row: ProductStock }>(), ids = [...new Set(serviceIds.filter(Boolean))];
    for (const s of await Promise.all(ids.map((id) => tx.get(db.collection(COLLECTIONS.productStock()).doc(id))))) {
      const row = s.data() as ProductStock | undefined;
      if (row && row.tenantId === tenantId) rows.set(s.id, { ref: s.ref, was: supplyOf(row), row: { ...row, spare: [...(row.spare ?? [])] } });
    }
    return new Shelf(db, tenantId, rows);
  }

  counted(id: string): boolean { return this.rows.has(id); }
  /** Counted, and nothing is free: it has to be ordered. Work we do not count is taken as it always was. */
  mustOrder(id: string): boolean { const r = this.rows.get(id); return r !== undefined && freeCars(r.row) < 1; }

  private change(id: string, by: (row: ProductStock) => void): void {
    const r = this.rows.get(id);
    if (!r) return;
    by(r.row);
    this.changed.add(id);
  }

  /** Keeps one car's worth for a booking. A product left over from an ended order is used first, and the Office is told. */
  hold(id: string, own = false): void {
    this.change(id, (row) => {
      if (freeCars(row) < 1) throw new HttpsError("failed-precondition", `${row.name} just ran out.`, { code: "must_order", serviceId: id });
      row.held += 1;
      const left = own ? undefined : row.spare.shift();
      if (left) this.resold.push({ serviceId: id, bookingId: left.bookingId });
    });
  }
  release(id: string): void { this.change(id, (row) => { row.held = Math.max(0, row.held - 1); }); }
  /** The work started: it is off the shelf. */
  use(id: string): void { this.change(id, (row) => { row.cars = Math.max(0, row.cars - 1); row.held = Math.max(0, row.held - 1); }); }
  arrive(id: string, cars: number): void { this.change(id, (row) => { row.cars += cars; }); }

  /** Everything an ended booking kept goes back. A product still on its way for it will go to the shelf. */
  end(b: Pick<Booking, "id" | "shelf" | "order">, now: string, paidForIt: boolean): void {
    for (const id of b.shelf ?? []) this.release(id);
    for (const i of b.order?.items ?? []) {
      if (i.state !== "ordered" && i.state !== "here") continue;
      this.change(i.serviceId, (row) => {
        if (i.state === "ordered") row.onTheWay = { cars: (row.onTheWay?.cars ?? 0) + 1, expectedDate: i.expectedDate ?? row.onTheWay?.expectedDate ?? null, orderedAt: i.orderedAt ?? now };
        if (paidForIt) row.spare.push({ bookingId: b.id });
      });
    }
  }

  write(tx: Transaction, now: string): void {
    const supply: Record<string, Supply> = {};
    for (const id of this.changed) {
      const r = this.rows.get(id);
      if (!r) continue;
      tx.set(r.ref, { ...r.row, updatedAt: now });
      if (supplyOf(r.row) !== r.was) supply[id] = supplyOf(r.row);
    }
    if (Object.keys(supply).length) writeSupply(tx, this.db, this.tenantId, supply);
    for (const s of this.resold) {
      const ref = this.db.collection(COLLECTIONS.staffAlerts()).doc(`spare_sold_${s.bookingId}_${s.serviceId}`);
      tx.set(ref, { id: ref.id, tenantId: this.tenantId, studioId: null, kind: "spare_product_sold", bookingId: s.bookingId, reason: this.rows.get(s.serviceId)?.row.name ?? "", createdAt: now });
    }
  }
}

/** Services the shelf has to answer for on this booking, in or out. */
export const shelfServices = (b: Pick<Booking, "shelf" | "order">): string[] => [...(b.shelf ?? []), ...(b.order?.items ?? []).map((i) => i.serviceId)];

export function writeSupply(tx: Transaction, db: Firestore, tenantId: string, services: Record<string, Supply | FirebaseFirestore.FieldValue>): void {
  tx.set(db.collection(COLLECTIONS.productSupply()).doc(tenantId), { tenantId, services }, { merge: true });
}

/** What the menus say. Services that are not counted are not in it. */
export async function readSupply(db: Firestore, tenantId: string): Promise<Record<string, Supply>> {
  const doc = (await db.collection(COLLECTIONS.productSupply()).doc(tenantId).get()).data() as { tenantId?: string; services?: Record<string, Supply> } | undefined;
  return doc?.tenantId === tenantId ? doc.services ?? {} : {};
}
