/**
 * AutoDeck Store. Signed-in customers order in the app and pay at the studio or on delivery
 * (owner, 16 Dec 2026); the office also sells at the counter. Collecting is free, delivery in
 * Ahmedabad costs the charge the owner sets. Mods are fitted at the studio.
 *
 * Money rules (owner, 23 Dec 2026): returns are a 7-day exchange only, unused and in the packing;
 * faulty or wrong items are refunded in full; an uncollected, unpaid order is cancelled after
 * 7 days; a fitted part is paid for before fitting starts; counter discounts need a reason.
 *
 * Pure rules shared by the server and the app. The client sends only product id, variant id and
 * quantity; prices, stock and the delivery charge always come from the server's records.
 */

export const STORE_DEPARTMENTS = ["Scent", "Clothing", "Accessories", "Car care", "Mods"] as const;
export type StoreDepartment = (typeof STORE_DEPARTMENTS)[number];

/** A size, colour or type. Its counts live in the stock ledger (inventoryItems), never on the product record. */
export interface StoreVariant {
  id: string;
  label: string;
  /** Free to sell now: on the shelf, less what is held for open orders. Filled in from the stock ledger on every read. */
  stock: number;
  /** Staff only. */
  onHand?: number;
  held?: number;
  sku?: string;
  barcode?: string | null;
}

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
  /** A limited drop: how many were made. */
  limitedCount?: number;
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
  /** This line's share of a counter discount. */
  discountPaise?: number;
  /** Units already swapped for something else, and units refunded. */
  exchangedQty?: number;
  refundedQty?: number;
}

/** Why a store sale is refunded. Anything else is an exchange. */
export const STORE_REFUND_REASONS = ["faulty", "wrong_item", "not_supplied"] as const;
export type StoreRefundReason = (typeof STORE_REFUND_REASONS)[number];
export const STORE_REFUND_REASON_TEXT: Record<StoreRefundReason, string> = {
  faulty: "Faulty item", wrong_item: "Wrong item given", not_supplied: "Order not supplied",
};

/** How staff take money for a sale. Account payments are recorded by the office only. */
export type StorePayMethod = "cash" | "upi_manual" | "bank_transfer";

export interface StoreRefund {
  id: string;
  at: string;
  amountPaise: number;
  reason: StoreRefundReason;
  note: string;
  lines: { productId: string; variantId: string; quantity: number }[];
}

export interface StoreOrder {
  id: string;
  tenantId: string;
  studioId: string;
  /** Ordered in the app, or sold at the counter. */
  channel: "app" | "counter";
  /** Null for a counter sale to someone without an account. */
  customerId: string | null;
  /** Typed at the counter for a buyer without an account. */
  buyerName?: string | null;
  buyerPhone?: string | null;
  /** Short order number shown to people, e.g. AD-S-1042. */
  number: string;
  lines: StoreOrderLine[];
  subtotalPaise: number;
  discountPaise: number;
  discountReason: string | null;
  deliveryPaise: number;
  /** What the buyer pays: items less discount less exchange credit, plus delivery. */
  totalPaise: number;
  /** Set on the sale made by an exchange. */
  exchangeOf?: { orderId: string; number: string; creditPaise: number } | null;
  fulfilment: StoreFulfilment;
  address: string | null;
  /** Preferred fitting day (YYYY-MM-DD) when the order has a mod. The studio confirms it. */
  fittingDay: string | null;
  /** The visit that fits the part, linked by staff. */
  fittingJobId?: string | null;
  note: string | null;
  /** Wrapped at the studio, with this note. Null when it is not a gift. */
  giftNote?: string | null;
  status: StoreOrderStatus;
  /** True once the money is taken; paymentId and invoiceId then point at the records. */
  paid: boolean;
  paymentId?: string | null;
  invoiceId?: string | null;
  invoiceNumber?: string | null;
  refundedPaise?: number;
  refunds?: StoreRefund[];
  /** Last moment an unused item can be exchanged. Set when the buyer gets the goods. */
  exchangeUntil?: string | null;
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

/** Share a whole-sale discount over its lines, exact to the paisa, so one line can later be exchanged or refunded for what was paid. */
export function spreadStoreDiscount(lines: StoreOrderLine[], discountPaise: number): StoreOrderLine[] {
  const subtotal = lines.reduce((s, l) => s + l.linePaise, 0);
  if (!Number.isInteger(discountPaise) || discountPaise < 0 || discountPaise > subtotal) throw new Error("Discount must be between zero and the items' price.");
  if (discountPaise === 0) return lines;
  let left = discountPaise, rest = subtotal;
  return lines.map((l) => {
    const share = rest === 0 ? 0 : Math.round((left * l.linePaise) / rest);
    left -= share; rest -= l.linePaise;
    return { ...l, discountPaise: share };
  });
}

/** Units of a line the buyer still has: not exchanged, not refunded. */
export function storeLineQtyLeft(l: Pick<StoreOrderLine, "quantity" | "exchangedQty" | "refundedQty">): number {
  return l.quantity - (l.exchangedQty ?? 0) - (l.refundedQty ?? 0);
}

/** What the buyer paid for the next `quantity` units of a line. Adding up every unit gives the line's paid price exactly. */
export function storeLineValuePaise(l: StoreOrderLine, quantity: number): number {
  const paid = l.linePaise - (l.discountPaise ?? 0);
  const gone = l.quantity - storeLineQtyLeft(l);
  const upTo = (n: number) => Math.floor((paid * n) / l.quantity);
  return upTo(gone + quantity) - upTo(gone);
}

const DAY_MS = 86_400_000;
export const STORE_EXCHANGE_DAYS = 7;
export const STORE_UNCOLLECTED_DAYS = 7;

/** Why this item cannot be exchanged now, in plain words; null when it can. */
export function storeExchangeProblem(o: Pick<StoreOrder, "status" | "exchangeUntil">, l: StoreOrderLine, quantity: number, nowMs: number): string | null {
  if (o.status !== "completed" || !o.exchangeUntil) return "Only items the customer already has can be exchanged.";
  if (nowMs > Date.parse(o.exchangeUntil)) return `The ${STORE_EXCHANGE_DAYS} days to exchange are over.`;
  if (l.fittedAtStudio) return "A fitted part cannot be exchanged.";
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > storeLineQtyLeft(l)) return "The customer does not have that many left to exchange.";
  return null;
}

/** When an unpaid order waiting at the counter is cancelled; null when it is never cancelled by itself. */
export function storeAutoCancelAt(o: Pick<StoreOrder, "status" | "paid" | "fulfilment" | "history" | "fittingDay" | "fittingJobId">): string | null {
  if (o.status !== "ready" || o.paid || o.fulfilment !== "collect" || o.fittingJobId) return null;
  const ready = [...o.history].reverse().find((h) => h.status === "ready");
  if (!ready) return null;
  // A part waits for its fitting day before the days start to count.
  const from = Math.max(Date.parse(ready.at), o.fittingDay ? Date.parse(`${o.fittingDay}T00:00:00+05:30`) : 0);
  return new Date(from + STORE_UNCOLLECTED_DAYS * DAY_MS).toISOString();
}

export const storeOrderNeedsFitting = (o: { lines: Pick<StoreOrderLine, "fittedAtStudio">[] }): boolean => o.lines.some((l) => l.fittedAtStudio);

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
export function storeStepAction(to: StoreOrderStatus, fulfilment: StoreFulfilment, fitted = false): string {
  switch (to) {
    case "packed": return "Mark packed";
    case "ready": return fitted ? "Ready to fit" : "Ready to collect";
    case "out_for_delivery": return "Sent for delivery";
    case "completed": return fulfilment === "deliver" ? "Mark delivered" : fitted ? "Mark fitted" : "Mark collected";
    case "cancelled": return "Cancel order";
    default: return "Update";
  }
}
