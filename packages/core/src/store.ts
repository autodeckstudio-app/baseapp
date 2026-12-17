/**
 * AutoDeck Store, first version (owner, 16 Dec 2026): signed-in customers order in the app and pay
 * at the studio. They collect at the studio for free or have it delivered in Ahmedabad for the
 * delivery charge the owner sets. Mods are fitted at the studio on a day the customer prefers;
 * the studio confirms the day.
 *
 * Pure rules shared by the server and the app. The client sends only product id, variant id and
 * quantity; prices, stock and the delivery charge always come from the server's records.
 */

export const STORE_DEPARTMENTS = ["Scent", "Clothing", "Accessories", "Car care", "Mods"] as const;
export type StoreDepartment = (typeof STORE_DEPARTMENTS)[number];

export interface StoreVariant { id: string; label: string; stock: number }

export interface StoreProduct {
  id: string;
  tenantId: string;
  name: string;
  department: StoreDepartment;
  blurb: string;
  /** Integer paise set by the owner. */
  pricePaise: number;
  active: boolean;
  variants: StoreVariant[];
  /** Mods: fitted at the studio. The price includes fitting. */
  fittedAtStudio?: boolean;
  /** Short facts shown under "Good to know", e.g. "Lasts · About 6 weeks". */
  facts?: { label: string; value: string }[];
  sortOrder?: number;
  updatedAt?: string;
}

export interface StoreSettings {
  /** The store is closed until the owner opens it. */
  open: boolean;
  /** Integer paise for delivery in Ahmedabad. */
  deliveryPaise: number;
}

export type StoreFulfilment = "collect" | "deliver";
export type StoreOrderStatus = "placed" | "packed" | "ready" | "out_for_delivery" | "completed" | "cancelled";

export interface StoreOrderLine {
  productId: string;
  variantId: string;
  name: string;
  variantLabel: string;
  quantity: number;
  unitPaise: number;
  linePaise: number;
  fittedAtStudio: boolean;
}

export interface StoreOrder {
  id: string;
  tenantId: string;
  customerId: string;
  /** Short order number shown to people, e.g. AD-S-1042. */
  number: string;
  lines: StoreOrderLine[];
  subtotalPaise: number;
  deliveryPaise: number;
  totalPaise: number;
  fulfilment: StoreFulfilment;
  address: string | null;
  /** Preferred fitting day (YYYY-MM-DD) when the order has a mod. The studio confirms it. */
  fittingDay: string | null;
  note: string | null;
  status: StoreOrderStatus;
  /** Paid at the studio or on delivery. Staff mark it paid. */
  paid: boolean;
  /** Four digits shown at the counter to collect. */
  collectionCode: string;
  history: { status: StoreOrderStatus; at: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface StoreLineInput { productId: string; variantId: string; quantity: number }

export type StorePriceError =
  | "empty" | "too_many_lines" | "bad_quantity" | "duplicate_line" | "unknown_product"
  | "not_for_sale" | "unknown_variant" | "out_of_stock" | "no_delivery_charge";

export type StorePriceResult =
  | { ok: true; lines: StoreOrderLine[]; subtotalPaise: number; deliveryPaise: number; totalPaise: number }
  | { ok: false; code: StorePriceError; detail?: string };

export const STORE_MAX_LINES = 10;
export const STORE_MAX_QTY = 10;

/** Price a bag from server records. Delivery is charged only when the customer chooses delivery. */
export function priceStoreBag(
  products: StoreProduct[],
  settings: StoreSettings,
  input: StoreLineInput[],
  fulfilment: StoreFulfilment,
): StorePriceResult {
  if (!input.length) return { ok: false, code: "empty" };
  if (input.length > STORE_MAX_LINES) return { ok: false, code: "too_many_lines" };
  const seen = new Set<string>();
  const lines: StoreOrderLine[] = [];
  for (const l of input) {
    if (!Number.isInteger(l.quantity) || l.quantity < 1 || l.quantity > STORE_MAX_QTY) return { ok: false, code: "bad_quantity" };
    const key = `${l.productId}:${l.variantId}`;
    if (seen.has(key)) return { ok: false, code: "duplicate_line" };
    seen.add(key);
    const p = products.find((x) => x.id === l.productId);
    if (!p) return { ok: false, code: "unknown_product", detail: l.productId };
    if (!p.active || !Number.isInteger(p.pricePaise) || p.pricePaise <= 0) return { ok: false, code: "not_for_sale", detail: p.id };
    const v = p.variants.find((x) => x.id === l.variantId);
    if (!v) return { ok: false, code: "unknown_variant", detail: key };
    if (v.stock < l.quantity) return { ok: false, code: "out_of_stock", detail: key };
    lines.push({
      productId: p.id, variantId: v.id, name: p.name, variantLabel: v.label, quantity: l.quantity,
      unitPaise: p.pricePaise, linePaise: p.pricePaise * l.quantity, fittedAtStudio: p.fittedAtStudio === true,
    });
  }
  let deliveryPaise = 0;
  if (fulfilment === "deliver") {
    if (!Number.isInteger(settings.deliveryPaise) || settings.deliveryPaise < 0) return { ok: false, code: "no_delivery_charge" };
    deliveryPaise = settings.deliveryPaise;
  }
  const subtotalPaise = lines.reduce((s, l) => s + l.linePaise, 0);
  return { ok: true, lines, subtotalPaise, deliveryPaise, totalPaise: subtotalPaise + deliveryPaise };
}

/** Plain words for each price error, for the customer. */
export const STORE_PRICE_ERROR_TEXT: Record<StorePriceError, string> = {
  empty: "Your bag is empty.",
  too_many_lines: "Too many items in one order. Split it into two.",
  bad_quantity: "Choose between 1 and 10 of each item.",
  duplicate_line: "An item is in your bag twice. Remove one.",
  unknown_product: "An item is no longer in the store. Remove it from your bag.",
  not_for_sale: "An item is not for sale right now. Remove it from your bag.",
  unknown_variant: "A size or colour is no longer available. Remove it from your bag.",
  out_of_stock: "An item just sold out. Lower the number or remove it.",
  no_delivery_charge: "Delivery is not available right now. Collect at the studio instead.",
};

/** Next steps a staff member may move an order to. Cancelled and completed are final. */
export function storeOrderNextSteps(order: Pick<StoreOrder, "status" | "fulfilment">): StoreOrderStatus[] {
  switch (order.status) {
    case "placed": return ["packed", "cancelled"];
    case "packed": return [order.fulfilment === "deliver" ? "out_for_delivery" : "ready", "cancelled"];
    case "ready": return ["completed", "cancelled"];
    case "out_for_delivery": return ["completed", "cancelled"];
    default: return [];
  }
}

/** The customer may cancel only before it is packed. */
export function customerCanCancelStoreOrder(order: Pick<StoreOrder, "status">): boolean {
  return order.status === "placed";
}

/** The steps the customer sees for an order, in order. */
export function storeOrderSteps(fulfilment: StoreFulfilment): { status: StoreOrderStatus; label: string }[] {
  return fulfilment === "deliver"
    ? [{ status: "placed", label: "Placed" }, { status: "packed", label: "Packed" }, { status: "out_for_delivery", label: "On its way" }, { status: "completed", label: "Delivered" }]
    : [{ status: "placed", label: "Placed" }, { status: "packed", label: "Packed" }, { status: "ready", label: "Ready" }, { status: "completed", label: "Collected" }];
}

/** One line for an order's state, in plain words. */
export function storeOrderHeadline(order: Pick<StoreOrder, "status" | "fulfilment">): string {
  switch (order.status) {
    case "placed": return "Order placed";
    case "packed": return "Packed";
    case "ready": return "Ready to collect";
    case "out_for_delivery": return "On its way";
    case "completed": return order.fulfilment === "deliver" ? "Delivered" : "Collected";
    case "cancelled": return "Cancelled";
  }
}

/** The button for moving an order to a step, as staff see it. */
export function storeStepAction(to: StoreOrderStatus, fulfilment: StoreFulfilment): string {
  switch (to) {
    case "packed": return "Mark packed";
    case "ready": return "Ready to collect";
    case "out_for_delivery": return "Sent for delivery";
    case "completed": return fulfilment === "deliver" ? "Mark delivered" : "Mark collected";
    case "cancelled": return "Cancel order";
    default: return "Update";
  }
}
