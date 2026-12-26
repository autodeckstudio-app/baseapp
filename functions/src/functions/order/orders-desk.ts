// The Office's Orders, Stock and Vendors. Vendors, counts and what a product costs us never leave the Office.
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { onTheApp, supplyOf, type Booking, type BookingOrder, type Customer, type ProductStock, type Service, type Vendor } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { mayUseProduct, writeSupply } from "../../lib/product-stock.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { assertRole, extractUser } from "../../middleware/auth.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { validate } from "../../middleware/validate.js";
import { ordersDeskSchema, saveProductStockSchema, saveVendorSchema } from "../../schemas/order.js";

const options = { region: "asia-south1", invoker: "public" as const, enforceAppCheck: shouldEnforceAppCheck() };

export interface DeskOrder { bookingId: string; customerId: string; customerName: string; phone: string | null; hasApp: boolean; car: string; plate: string | null; order: BookingOrder; since: string; totalPaise: number; paidPaise: number }

/** Every open order, the shelf and the vendors, in one read. */
export const getOrdersDesk = onCall(options, async (request): Promise<{ orders: DeskOrder[]; stock: ProductStock[]; vendors: Vendor[] }> => {
  const user = extractUser(request);
  assertRole(user, "admin");
  validate(ordersDeskSchema, request.data ?? {});
  await enforceRateLimit(subjectFrom(user), "office.queue");
  const db = getFirestore(), mine = (name: string) => db.collection(name).where("tenantId", "==", user.claims.tenantId).limit(500).get();
  const [open, stock, vendors] = await Promise.all([db.collection(COLLECTIONS.bookings()).where("order.step", "in", ["to_order", "ordered", "unavailable", "here"]).limit(300).get(), mine(COLLECTIONS.productStock()), mine(COLLECTIONS.vendors())]);
  const rows = open.docs.map((d) => ({ ...(d.data() as Booking), id: d.id })).filter((b) => b.tenantId === user.claims.tenantId && b.status === "CONFIRMED" && b.order);
  const ids = [...new Set(rows.map((b) => b.customerId))];
  const people = new Map((ids.length ? await db.getAll(...ids.map((id) => db.collection(COLLECTIONS.customers()).doc(id))) : []).map((d) => [d.id, d.data() as Customer | undefined]));
  const orders = rows.flatMap((b): DeskOrder[] => {
    const c = people.get(b.customerId), v = b.vehicleSnapshot;
    return b.order ? [{ bookingId: b.id, customerId: b.customerId, customerName: c?.name ?? "Customer", phone: c?.phone ?? null, hasApp: c ? onTheApp(c) : false, car: [v?.make, v?.model].filter(Boolean).join(" ") || "Car", plate: v?.registrationNumber ?? null, order: b.order, since: b.confirmedAt ?? b.createdAt, totalPaise: b.totalAmount, paidPaise: b.paymentStatus === "paid" ? b.totalAmount : b.combinedPayment?.payNowPaise ?? 0 }] : [];
  }).sort((x, y) => x.since.localeCompare(y.since));
  return { orders, stock: stock.docs.map((d) => d.data() as ProductStock).sort((x, y) => x.name.localeCompare(y.name)), vendors: vendors.docs.map((d) => d.data() as Vendor).sort((x, y) => x.name.localeCompare(y.name)) };
});

/** Counts, restocks and settings of one product we sell. */
export const saveProductStock = onCall(options, async (request): Promise<{ stock: ProductStock | null }> => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(saveProductStockSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "inventory.txn");
  const db = getFirestore(), tenantId = user.claims.tenantId, ref = db.collection(COLLECTIONS.productStock()).doc(data.serviceId);
  return db.runTransaction(async (tx) => {
    const [stockDoc, serviceDoc, vendorDoc] = await Promise.all([tx.get(ref), tx.get(db.collection(COLLECTIONS.services()).doc(data.serviceId)), data.do === "save" && data.vendorId ? tx.get(db.collection(COLLECTIONS.vendors()).doc(data.vendorId)) : null]);
    const was = stockDoc.data() as ProductStock | undefined, service = serviceDoc.data() as Service | undefined, now = new Date().toISOString();
    if (!service || service.tenantId !== tenantId || (was && was.tenantId !== tenantId)) throw new HttpsError("not-found", "Service not found.");
    if (vendorDoc && (vendorDoc.data() as Vendor | undefined)?.tenantId !== tenantId) throw new HttpsError("not-found", "Vendor not found.");
    const log = (after: Record<string, unknown>) => writeAuditLog(tx, { action: "productStock.changed", entityType: "ProductStock", entityId: ref.id, user, studioId: null, before: { cars: was?.cars ?? null, held: was?.held ?? null }, after: { did: data.do, ...after } });
    if (data.do === "stop") {
      if (was?.held) throw new HttpsError("failed-precondition", `${was.held} kept for a booking. Finish or move that booking first.`);
      if (was) { tx.delete(ref); writeSupply(tx, db, tenantId, { [data.serviceId]: FieldValue.delete() }); log({}); }
      return { stock: null };
    }
    if (!mayUseProduct(service)) throw new HttpsError("failed-precondition", "This service does not use a product we order for a car.");
    const row: ProductStock = was ?? { id: ref.id, tenantId, name: service.name, cars: 0, held: 0, tellMeAt: 1, vendorId: null, costPaise: null, lastDate: null, onTheWay: null, spare: [], updatedAt: now };
    const next: ProductStock = { ...row, name: service.name, updatedAt: now };
    if (data.do === "save") {
      if (data.cars !== undefined) next.cars = data.cars;
      if (data.tellMeAt !== undefined) next.tellMeAt = data.tellMeAt;
      if (data.vendorId !== undefined) next.vendorId = data.vendorId;
      if (data.costPaise !== undefined) next.costPaise = data.costPaise;
      if (data.lastDate !== undefined) next.lastDate = data.lastDate;
    } else if (data.do === "ordered") {
      next.onTheWay = { cars: (row.onTheWay?.cars ?? 0) + data.cars, expectedDate: data.expectedDate ?? row.onTheWay?.expectedDate ?? null, orderedAt: now };
    } else {
      const left = (row.onTheWay?.cars ?? 0) - data.cars;
      next.cars = row.cars + data.cars;
      next.onTheWay = row.onTheWay && left > 0 ? { ...row.onTheWay, cars: left } : null;
    }
    if (next.cars < next.held) throw new HttpsError("failed-precondition", `${next.held} kept for bookings. The count cannot be lower than that.`);
    tx.set(ref, next);
    writeSupply(tx, db, tenantId, { [data.serviceId]: supplyOf(next) });
    log({ cars: next.cars, onTheWay: next.onTheWay?.cars ?? 0 });
    return { stock: next };
  });
});

/** Adds or changes a vendor. A vendor is turned off, never deleted, so old orders keep their name. */
export const saveVendor = onCall(options, async (request): Promise<{ vendor: Vendor }> => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const { vendorId, ...data } = validate(saveVendorSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "inventory.txn");
  const db = getFirestore(), col = db.collection(COLLECTIONS.vendors()), ref = vendorId ? col.doc(vendorId) : col.doc();
  return db.runTransaction(async (tx) => {
    const was = (await tx.get(ref)).data() as Vendor | undefined, now = new Date().toISOString();
    if (vendorId && was?.tenantId !== user.claims.tenantId) throw new HttpsError("not-found", "Vendor not found.");
    const vendor: Vendor = { ...data, id: ref.id, tenantId: user.claims.tenantId, createdAt: was?.createdAt ?? now, updatedAt: now };
    tx.set(ref, vendor);
    writeAuditLog(tx, { action: "vendor.saved", entityType: "Vendor", entityId: ref.id, user, studioId: null, ...(was ? { before: { active: was.active, brands: was.brands } } : {}), after: { active: vendor.active, brands: vendor.brands } });
    return { vendor };
  });
});
