export type InventoryCategory = "PPF_FILM" | "CERAMIC" | "WASH" | "INTERIOR" | "OTHER" | "RETAIL"; // RETAIL: store goods, added and named from the Store screen
export type InventoryUnit = "ML" | "FT" | "PCS" | "GM";

/** Anything counted at a studio: a workshop material, or one size or colour of a store item. */
export interface InventoryItem {
  id: string;
  tenantId: string;
  studioId: string;
  name: string;
  category: InventoryCategory;
  unit: InventoryUnit;
  stockQty: number;
  lowStockThreshold: number;
  costPerUnit: number; // paise per unit
  active: boolean;
  /** Store goods only: units promised to open orders. Free to sell = stockQty - heldQty. */
  heldQty?: number;
  storeProductId?: string;
  storeVariantId?: string;
  sku?: string;
  barcode?: string | null;
  createdAt: string; // ISO
  updatedAt: string; // ISO
}

export type InventoryTxnType = "PURCHASE" | "USAGE" | "ADJUSTMENT" | "WASTAGE" | "SALE" | "RETURN";

/**
 * One stock movement, written in the same transaction as the item's stockQty (recordInventoryTxn for
 * the workshop, lib/store-stock for store sales and returns), so the log always adds up to the count.
 */
export interface InventoryTxn {
  id: string;
  tenantId: string;
  studioId: string;
  itemId: string;
  type: InventoryTxnType;
  qtyDelta: number; // positive = stock in, negative = stock out
  refType: "job" | "invoice" | "storeOrder" | "none";
  refId: string | null;
  notes: string | null;
  createdBy: string; // auth uid
  createdAt: string; // ISO
}
