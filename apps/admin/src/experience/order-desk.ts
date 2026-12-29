// What the Orders page works out from one read: what to buy from whom, what is on its way, and the words for the vendor.
import { freeCars, levelOfService, PROTECTION_LEVELS, runningLow, sameBrand, serviceBrand, type OrderItem, type ProductStock, type Service, type Vendor } from "@autodeck/core";
import { shiftDay } from "../lib/format";
import type { DeskOrder, OrdersDesk } from "../lib/orders-service";

export type ProductService = Pick<Service, "id" | "name" | "category" | "active"> & { brand?: string | null; customerMenu?: Service["customerMenu"] };
export type OrderLine = { order: DeskOrder; item: OrderItem };
export const linesOf = (orders: readonly DeskOrder[], state: OrderItem["state"]): OrderLine[] => orders.flatMap((order) => order.order.items.filter((i) => i.state === state).map((item) => ({ order, item })));

export const brandOf = (s: ProductService | undefined): string | null => (s ? serviceBrand(s as Service) : null);
/** The vendor set on the product, or the one who supplies its brand. */
export function vendorFor(serviceId: string, desk: Pick<OrdersDesk, "stock" | "vendors">, services: readonly ProductService[]): Vendor | null {
  const set = desk.stock.find((s) => s.id === serviceId)?.vendorId, brand = brandOf(services.find((s) => s.id === serviceId));
  return desk.vendors.find((v) => v.id === set) ?? (brand ? desk.vendors.find((v) => v.active && v.brands.some((b) => sameBrand(b, brand))) : undefined) ?? null;
}
/** "Garware Premium", without saying the brand twice. */
const plain = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, "");
export const productName = (name: string, brand: string | null): string => (brand && !plain(name).startsWith(plain(brand)) ? `${brand} ${name}` : name);

export type ToBuy = { vendor: Vendor | null; orders: OrderLine[]; low: ProductStock[] };
/** One group for each vendor, so several products go in one message. Work without a vendor yet comes last. */
export function toBuy(desk: OrdersDesk, services: readonly ProductService[]): ToBuy[] {
  const groups = new Map<string, ToBuy>();
  const at = (id: string): ToBuy => {
    const vendor = vendorFor(id, desk, services), key = vendor?.id ?? "", g = groups.get(key) ?? { vendor, orders: [], low: [] };
    groups.set(key, g);
    return g;
  };
  for (const l of linesOf(desk.orders, "to_order")) at(l.item.serviceId).orders.push(l);
  for (const s of desk.stock.filter(runningLow)) at(s.id).low.push(s);
  return [...groups.values()].sort((a, b) => Number(!a.vendor) - Number(!b.vendor) || (a.vendor?.name ?? "").localeCompare(b.vendor?.name ?? ""));
}

/** Asking what it costs before we give the customer a price. Never who the customer is. */
export const askVendorWords = (what: string, car: string): string => `Hello, this is AutoDeck. Do you have this?\n${what}, for a ${car}\nPlease send the price and how many days it takes.`;

/** The message for the vendor: products and how many cars. Never a customer, a car or a price. */
export function vendorWords(items: readonly string[]): string {
  const count = new Map<string, number>();
  for (const i of items) count.set(i, (count.get(i) ?? 0) + 1);
  return ["Hello, this is AutoDeck. Please send:", ...[...count].map(([name, n]) => `${name}, for ${n} ${n === 1 ? "car" : "cars"}`), "Which day can it be here?"].join("\n");
}
export const expectedFrom = (vendor: Vendor | null, today: string): string => (vendor?.usualDays ? shiftDay(today, vendor.usualDays) : "");

export const stockWords = (s: ProductStock): string => [`${s.cars} on the shelf`, s.held ? `${s.held} held for a booking` : "", s.onTheWay ? `${s.onTheWay.cars} on the way` : ""].filter(Boolean).join(", ");
export const freeWords = (s: ProductStock): string => (freeCars(s) ? `${freeCars(s)} free` : "None free");

type ShelfRow = { service: ProductService; stock: ProductStock | null };
/** What can sit on the shelf: the four kinds of protection, modifications, and anything already counted. */
export function shelfGroups(services: readonly ProductService[], stock: readonly ProductStock[]): { title: string; rows: ShelfRow[] }[] {
  const rows = services.map((service) => ({ service, stock: stock.find((s) => s.id === service.id) ?? null, level: levelOfService(service as Service)?.name ?? (["modifications", "tinting"].includes(service.category) ? "Modifications" : null) }));
  const shown = rows.filter((r) => r.stock || (r.level && r.service.active));
  return [...PROTECTION_LEVELS.map((l) => l.name), "Modifications", null].map((name) => ({ title: name ?? "Other work", rows: shown.filter((r) => r.level === name) })).filter((g) => g.rows.length > 0);
}
