import { describe, expect, it, vi } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { BOOKING_RULES, orderPayment, roundedCombinedCheckoutAmounts, type Booking, type ProductStock, type ServiceJob } from "@autodeck/core";
import { MockPaymentProvider } from "../../lib/mock-payment-provider.js";

const h = vi.hoisted(() => ({ provider: null as unknown }));
vi.mock("../../lib/combined-booking.js", async (orig) => ({ ...(await orig<object>()), combinedCheckoutEnabled: () => true }));
vi.mock("../../lib/advance-payment.js", async (orig) => ({ ...(await orig<object>()), advancePaymentEnabled: () => true }));
vi.mock("../../lib/razorpay-provider.js", () => ({ getPaymentProvider: () => h.provider }));

import { adminCancelBooking } from "../../functions/booking/adminCancelBooking.js";
import { cancelBooking } from "../../functions/booking/cancelBooking.js";
import { createBooking } from "../../functions/booking/createBooking.js";
import { removeBookingService } from "../../functions/booking/removeBookingService.js";
import { rescheduleBooking } from "../../functions/booking/rescheduleBooking.js";
import { advanceJobStatus } from "../../functions/job/advanceJobStatus.js";
import { getOfficeQueue } from "../../functions/office/getOfficeQueue.js";
import { getOrdersDesk, saveProductStock, saveVendor } from "../../functions/order/orders-desk.js";
import { orderProduct } from "../../functions/order/orderProduct.js";
import { updateProductOrder } from "../../functions/order/updateProductOrder.js";
import { getCombinedReturnReview } from "../../functions/payment/combinedReturnReview.js";
import { requestAdvancePayment } from "../../functions/payment/requestAdvancePayment.js";
import { customerWords } from "../../functions/customer/customerWords.js";
import { withWords } from "../../lib/customer-words.js";
import { sweepExpiredBookingHolds } from "../../lib/booking-hold.js";
import { flagMissedBookings } from "../../lib/missed-bookings.js";
import { buildNotification } from "../../lib/notification-events.js";
import { processProviderEvent } from "../../lib/razorpay-webhook.js";

h.provider = new MockPaymentProvider();
const db = getFirestore();
let n = 0;
const doc = async <T,>(col: string, id: string) => (await db.collection(col).doc(id).get()).data() as T;
const day = (from: number) => new Date(Date.now() + from * 86_400_000).toISOString().slice(0, 10);
const call = (fn: { run: (r: never) => unknown }, auth: object, data: object) => fn.run({ auth, data } as never) as Promise<never>;
const FILM = 11_500_100, WASH = 60_000;

/** A studio that sells one film, counted on the shelf, and one wash. */
async function studio(cars: number) {
  const id = `ord-${Date.now()}-${++n}`, studioId = `s-${id}`, film = `film-${id}`, wash = `wash-${id}`;
  const who = (role: string, uid: string) => ({ uid, token: { role, tenantId: id, studioId: role === "studio" ? studioId : null } });
  const admin = who("admin", `admin-${id}`), staff = who("studio", `staff-${id}`);
  const base = { tenantId: id, active: true, vehicleCategoryPricing: [], priceOnRequest: false };
  await db.collection("services").doc(film).set({ ...base, id: film, name: "Premium Film", category: "ppf", basePrice: FILM, estimatedDurationMinutes: 480, requiredBayType: "protection" });
  await db.collection("services").doc(wash).set({ ...base, id: wash, name: "Regular Wash", category: "washing", basePrice: WASH, estimatedDurationMinutes: 45, requiredBayType: "wash" });
  await db.collection("studioConfig").doc(studioId).set({ studioId, tenantId: id, name: "Fixture", timezone: "Asia/Kolkata", currency: "INR", taxRatePercent: 0, taxDescription: "", holidays: [], bookingRules: BOOKING_RULES,
    bays: [{ id: `w-${id}`, active: true, bayType: "wash" }, { id: `p-${id}`, active: true, bayType: "protection" }, { id: `q-${id}`, active: true, bayType: "protection" }], operatingHours: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, open: "09:00", close: "21:00", closed: false })) });
  await call(saveProductStock, admin, { do: "save", serviceId: film, cars });
  const customer = async () => {
    const c = `c${++n}-${id}`, vehicleId = `v-${c}`, auth = who("customer", `u-${c}`);
    await db.collection("customers").doc(c).set({ id: c, authUid: auth.uid, tenantId: id, name: "Fixture", phone: "+910000000000", appSince: null, deletedAt: null });
    await db.collection("vehicles").doc(vehicleId).set({ id: vehicleId, tenantId: id, ownerId: c, registrationNumber: "SYNTHETIC", make: "Fixture", model: "Creta", year: 2026, color: "White", photoUrl: null });
    return { id: c, vehicleId, auth };
  };
  const shelf = () => doc<ProductStock>("productStock", film), supply = async () => (await doc<{ services: Record<string, string> }>("productSupply", id)).services[film];
  return { id, studioId, film, wash, admin, staff, customer, shelf, supply };
}
type S = Awaited<ReturnType<typeof studio>>;
type C = Awaited<ReturnType<S["customer"]>>;

const orderData = (s: S, c: C, o: object = {}, total = FILM) => {
  const p = orderPayment(total, BOOKING_RULES);
  return { serviceId: s.film, vehicleId: c.vehicleId, vehicleCategory: "sedan", studioId: s.studioId, idempotencyKey: `i-${c.id}`, expectedTotalPaise: p.totalPaise, expectedPayNowPaise: p.payNowPaise, rulesVersion: BOOKING_RULES.version, ...o };
};
async function handle(s: S, c: C, b: Booking) {
  const jobId = (await db.collection("jobs").where("bookingId", "==", b.id).get()).docs[0]!.id;
  const step = (name: string, o: object = {}) => call(updateProductOrder, s.admin, { bookingId: b.id, serviceId: s.film, step: name, ...o });
  return { id: b.id, jobId, auth: c.auth, step, b: () => doc<Booking>("bookings", b.id), j: () => doc<ServiceJob>("jobs", jobId) };
}
const pay = async (paymentId: string) => {
  const p = await doc<{ amount: number; razorpayPaymentLinkId: string }>("payments", paymentId);
  await processProviderEvent(db, { eventType: "payment.captured", providerEventId: `event-${paymentId}`, providerPaymentId: `cap-${paymentId}`, providerPaymentLinkId: p.razorpayPaymentLinkId, providerOrderId: null, providerRefundId: null, providerPaymentEntityCurrency: "INR", amount: p.amount, currency: "INR" } as never);
};
/** The customer orders in the app and pays half. */
async function ordered(s: S, o: object = {}, total = FILM) {
  const c = await s.customer(), { booking } = await call(orderProduct, c.auth, orderData(s, c, o, total)) as unknown as { booking: Booking };
  const x = await handle(s, c, booking), { paymentId } = await call(requestAdvancePayment, c.auth, { bookingId: x.id, expectedAdvancePaise: booking.combinedPayment!.payNowPaise }) as unknown as { paymentId: string };
  await pay(paymentId);
  return { ...x, c };
}
const inStock = async (s: S, date = day(5)) => {
  const c = await s.customer(), cp = roundedCombinedCheckoutAmounts(FILM, "advance20");
  const { booking } = await call(createBooking, c.auth, { serviceId: s.film, studioId: s.studioId, vehicleId: c.vehicleId, vehicleCategory: "sedan", scheduledDate: date, scheduledTime: "10:00", idempotencyKey: `b-${c.id}`, payMode: "studio", advanceFlowVersion: 1, rulesVersion: BOOKING_RULES.version, combinedReview: { version: 3, paymentChoice: "advance20", expectedTotalPaise: cp.totalPaise, expectedPayNowPaise: cp.payNowPaise } }) as unknown as { booking: Booking };
  return handle(s, c, booking);
};
const move = (x: { id: string; auth: object }, to: number) => call(rescheduleBooking, x.auth, { bookingId: x.id, newDate: day(to), newTime: "10:00", idempotencyKey: `mv-${x.id}-${to}` });
const advance = async (s: S, x: { jobId: string; j: () => Promise<ServiceJob> }) => { const j = await x.j(); await call(advanceJobStatus, s.admin, { jobId: x.jobId, expectedStatus: j.status, expectedUpdatedAt: j.updatedAt, operationId: `op-${++n}` }); };
const cancel = (x: { id: string; auth: object }) => call(cancelBooking, x.auth, { bookingId: x.id, reason: "Plans changed", customerContext: true });
const plan = async (s: S, x: { id: string }) => (await call(getCombinedReturnReview, s.admin, { bookingId: x.id }) as unknown as { plan: { paidPaise: number; feePaise: number; refundPaise: number } }).plan;
const told = async (x: { id: string }, action: string) => Promise.all((await db.collection("auditLog").where("entityId", "==", x.id).where("action", "==", action).get()).docs.map((d) => buildNotification(db, { id: d.id, ...d.data() } as never)));

describe("ordering a product for a car", () => {
  it("half is paid, it is ordered, it arrives, and only then a time is picked; the work takes it off the shelf", async () => {
    const s = await studio(0), x = await ordered(s);
    expect(await s.supply()).toBe("order");
    let b = await x.b();
    expect(b).toMatchObject({ status: "CONFIRMED", paymentStatus: "partial", bayId: "", order: { step: "to_order" }, combinedPayment: { payNowPaise: 5_750_100, balancePaise: 5_750_000 } });
    expect((await told(x, "booking.confirmed"))[0]).toMatchObject({ title: "Thank you, 50% received" });
    await expect(move(x, 5)).rejects.toThrow(/Times open once/);
    await expect(call(updateProductOrder, s.staff, { bookingId: x.id, serviceId: s.film, step: "ordered" })).rejects.toThrow();
    await x.step("ordered", { expectedDate: day(3) });
    await x.step("ordered", { expectedDate: day(3) });
    expect(await told(x, "order.updated")).toMatchObject([{ type: "order_update", title: "Your order is placed" }]);
    // Closing time never ends or misses an order that is on its way.
    await flagMissedBookings(db, Date.now() + 30 * 86_400_000);
    expect((await x.b()).status).toBe("CONFIRMED");
    await x.step("received");
    b = await x.b();
    expect(b).toMatchObject({ order: { step: "here", items: [{ state: "here" }] }, shelf: [s.film] });
    expect(await s.shelf()).toMatchObject({ cars: 1, held: 1 });
    expect(await s.supply()).toBe("order");
    await move(x, 5);
    b = await x.b();
    expect(b).toMatchObject({ waitingSince: null, scheduledDate: day(5), order: { step: "booked" }, rescheduleCount: 0 });
    expect(b.bayId).not.toBe("");
    await advance(s, x);
    await advance(s, x);
    expect((await x.j()).status).toBe("IN_PROGRESS");
    expect(await s.shelf()).toMatchObject({ cars: 0, held: 0 });
    expect((await x.b()).shelf).toEqual([]);
  });

  it("everything goes back before we order; after that half pays for it, and it becomes shelf stock for the next customer", async () => {
    const s = await studio(0), early = await ordered(s), late = await ordered(s);
    await cancel(early);
    expect(await plan(s, early)).toMatchObject({ paidPaise: 5_750_100, feePaise: 0, refundPaise: 5_750_100 });
    expect((await early.b()).order?.step).toBe("ended");
    await late.step("ordered", { expectedDate: day(3) });
    await cancel(late);
    expect(await plan(s, late)).toMatchObject({ feePaise: 5_750_100, refundPaise: 0 });
    expect(await s.shelf()).toMatchObject({ cars: 0, held: 0, onTheWay: { cars: 1 }, spare: [{ bookingId: late.id }] });
    await call(saveProductStock, s.admin, { do: "received", serviceId: s.film, cars: 1 });
    expect(await s.supply()).toBe("stock");
    await inStock(s);
    expect((await db.collection("staffAlerts").doc(`spare_sold_${late.id}_${s.film}`).get()).data()).toMatchObject({ kind: "spare_product_sold", bookingId: late.id });
    expect(await s.shelf()).toMatchObject({ cars: 1, held: 1, onTheWay: null, spare: [] });
  });

  it("when AutoDeck ends it after ordering, the half goes back too", async () => {
    const s = await studio(0), x = await ordered(s);
    await x.step("ordered");
    await call(adminCancelBooking, s.admin, { bookingId: x.id, reason: "Our side", feeAction: "waive" });
    expect(await plan(s, x)).toMatchObject({ feePaise: 0, refundPaise: 5_750_100 });
    expect((await s.shelf()).spare).toEqual([]);
  });

  it("not available, then ordered after all; something damaged gives the picked time back", async () => {
    const s = await studio(0), x = await ordered(s);
    await x.step("unavailable");
    expect((await told(x, "order.updated"))[0]).toMatchObject({ title: "We could not get this product" });
    await x.step("ordered", { expectedDate: day(2) });
    await x.step("received");
    await move(x, 5);
    await expect(x.step("problem")).rejects.toThrow(/expectedDate/);
    await x.step("problem", { expectedDate: day(9) });
    const b = await x.b();
    expect(b).toMatchObject({ bayId: "", order: { step: "ordered", items: [{ problem: true, expectedDate: day(9) }] }, shelf: [] });
    expect(b.waitingSince).toBeTruthy();
    expect(await s.shelf()).toMatchObject({ cars: 0, held: 0 });
    await expect(move(x, 6)).rejects.toThrow(/Times open once/);
  });

  it("no time picked for 60 days ends the order and half stays", async () => {
    const s = await studio(0), x = await ordered(s);
    await x.step("received");
    await flagMissedBookings(db, Date.now() + 59 * 86_400_000);
    expect((await x.b()).status).toBe("CONFIRMED");
    await flagMissedBookings(db, Date.now() + 61 * 86_400_000);
    expect(await x.b()).toMatchObject({ status: "CANCELLED", cancellationReason: "Ended: no time was picked.", order: { step: "ended" } });
    expect(await s.shelf()).toMatchObject({ cars: 1, held: 0, spare: [{ bookingId: x.id }] });
  });

  it("an unpaid order closes by itself, and a second tap does not make a second one", async () => {
    const s = await studio(0), c = await s.customer(), data = orderData(s, c);
    const one = await call(orderProduct, c.auth, data) as unknown as { booking: Booking }, two = await call(orderProduct, c.auth, data) as unknown as { booking: Booking };
    expect(two.booking.id).toBe(one.booking.id);
    await expect(call(updateProductOrder, s.admin, { bookingId: one.booking.id, serviceId: s.film, step: "ordered" })).rejects.toThrow(/not paid yet/);
    await sweepExpiredBookingHolds(db, Date.now() + 20 * 60_000);
    expect(await doc<Booking>("bookings", one.booking.id)).toMatchObject({ status: "EXPIRED", order: { step: "ended" } });
    await expect(call(orderProduct, c.auth, { ...data, idempotencyKey: `other-${c.id}`, expectedPayNowPaise: 100 })).rejects.toThrow(/price changed/);
  });

  it("a wash next to it can come off for free, and the order goes on", async () => {
    const s = await studio(0), x = await ordered(s, { extraServiceIds: [s.wash] }, FILM + WASH);
    await x.step("ordered", { expectedDate: day(3) });
    await x.step("received");
    await move(x, 6);
    const { feePaise, refundPaise, totalPaise } = await call(removeBookingService, x.auth, { bookingId: x.id, serviceId: s.wash, preview: true }) as unknown as { feePaise: number; refundPaise: number; totalPaise: number };
    expect([feePaise, totalPaise]).toEqual([0, FILM]);
    await call(removeBookingService, x.auth, { bookingId: x.id, serviceId: s.wash, expected: { feePaise, refundPaise, totalPaise } });
    expect(await x.b()).toMatchObject({ order: { step: "booked", items: [{ state: "here" }] }, shelf: [s.film], totalAmount: FILM });
  });
});

describe("the customer changed their car", () => {
  it("the order moves to another of their cars of the same size, and the money stays", async () => {
    const s = await studio(0), { c, id: bookingId } = await ordered(s), second = `v2-${c.id}`, big = `v3-${c.id}`;
    const toCar = (vehicleId: string, auth: object = s.admin) => call(updateProductOrder, auth, { bookingId, step: "car", vehicleId });
    const base = (await db.collection("vehicles").doc(c.vehicleId).get()).data()!;
    for (const [id, category] of [[second, "sedan"], [big, "suv"]] as const) await db.collection("vehicles").doc(id).set({ ...base, id, model: "Second", category });
    const other = await s.customer(), was = await doc<Booking>("bookings", bookingId);
    await expect(toCar(big)).rejects.toThrow("does not fit");
    await expect(toCar(other.vehicleId)).rejects.toThrow("this customer's cars");
    await expect(toCar(second, s.staff)).rejects.toMatchObject({ code: "permission-denied" });
    await toCar(second);
    const b = await doc<Booking>("bookings", bookingId), job = (await db.collection("jobs").where("bookingId", "==", bookingId).get()).docs[0]!.data();
    expect(b).toMatchObject({ vehicleId: second, vehicleSnapshot: { model: "Second" }, totalAmount: was.totalAmount, paymentStatus: was.paymentStatus, order: was.order });
    expect(job["vehicleId"]).toBe(second);
  });
});

describe("at the counter", () => {
  it("the team takes half in cash and the car goes home; UPI is for the Office", async () => {
    const s = await studio(0), c = await s.customer(), data = orderData(s, c, { counter: { customerId: c.id, method: "cash" } });
    await expect(call(orderProduct, s.staff, { ...data, counter: { customerId: c.id, method: "upi_manual" } })).rejects.toThrow(/Only the Office/);
    await expect(call(orderProduct, c.auth, data)).rejects.toThrow();
    const { booking } = await call(orderProduct, s.staff, data) as unknown as { booking: Booking }, x = await handle(s, c, booking);
    expect(await x.b()).toMatchObject({ status: "CONFIRMED", paymentStatus: "partial", order: { step: "to_order" } });
    expect(await doc("payments", `advance-${x.id}`)).toMatchObject({ method: "cash", status: "completed", amount: 5_750_100 });
    expect(await call(getOfficeQueue, s.admin, {})).toMatchObject({ failed: [], ordersToDo: 1, ordersHere: 0, stockLow: 1, waitingForTime: 0 });
    const desk = await call(getOrdersDesk, s.admin, {}) as unknown as { orders: object[]; stock: object[] };
    expect(desk.orders).toMatchObject([{ bookingId: x.id, hasApp: false, car: "Fixture Creta", paidPaise: 5_750_100 }]);
    await expect(call(getOrdersDesk, s.staff, {})).rejects.toThrow();
    await cancel(x);
    expect(await plan(s, x)).toMatchObject({ paidPaise: 5_750_100, refundPaise: 5_750_100 });
  });

  it("a price they said yes to is ordered with half, by the Office, once", async () => {
    const s = await studio(0), c = await s.customer(), id = `q-${c.id}`, offer = { revision: 1, totalPaise: 9_000_000, workingMinutes: 480, included: "Film", excluded: "", termsVersion: "t1", mustOrder: true, lines: [{ kind: "part", label: "Gloss film roll", amountPaise: 8_000_000 }, { kind: "labour", label: "Fitting", amountPaise: 1_000_000 }] };
    await db.collection("services").doc(s.wash).update({ category: "ppf", priceOnRequest: true, requiredBayType: "protection" });
    await db.collection("serviceQuoteJourneys").doc(id).set({ id, tenantId: s.id, customerId: c.id, studioId: s.studioId, version: 3, phase: "accepted", acceptedRevision: 1, offer, scope: { serviceId: s.wash, vehicleId: c.vehicleId, coverage: "Film", productKey: null }, history: [] });
    const pick = { serviceId: s.wash, studioId: s.studioId, vehicleId: c.vehicleId, vehicleCategory: "sedan", scheduledDate: day(5), scheduledTime: "10:00", idempotencyKey: `t-${c.id}`, payMode: "studio", serviceQuoteId: id, quoteRevision: 1, quoteTermsVersion: "t1" };
    await expect(call(createBooking, c.auth, pick)).rejects.toThrow();
    const data = { ...orderData(s, c, { serviceId: s.wash, quote: { id, revision: 1, termsVersion: "t1" }, counter: { customerId: c.id, method: "upi_manual" } }, 9_000_000) };
    const { booking } = await call(orderProduct, s.admin, data) as unknown as { booking: Booking };
    expect(await doc<Booking>("bookings", booking.id)).toMatchObject({ order: { step: "to_order", items: [{ name: "Gloss film roll" }] }, totalAmount: 9_000_000, paymentStatus: "partial", quoteJourneyId: id, durationMinutes: 480 });
    expect(await doc("serviceQuoteJourneys", id)).toMatchObject({ phase: "visit_booked", bookingId: booking.id });
    await expect(call(orderProduct, s.admin, { ...data, idempotencyKey: `again-${c.id}` })).rejects.toThrow();
  });

  it("without the app, the newest words wait for the Office until they are sent", async () => {
    const s = await studio(0), c = await s.customer(), { booking } = await call(orderProduct, s.staff, orderData(s, c, { counter: { customerId: c.id, method: "cash" } })) as unknown as { booking: Booking };
    const save = async (type: string, title: string, createdAt: string) => { const note = await withWords(db, { id: `${title}-${c.id}`, tenantId: s.id, userId: c.id, auditLogId: "a", type, title, body: "Text", entityType: "Booking", entityId: booking.id, createdAt, readAt: null } as never); await db.collection("notifications").doc(note.id).set(note); return note; };
    expect((await save("invoice_issued", "Bill", new Date().toISOString())).toTell).toBeUndefined();
    await save("order_update", "Ordered", new Date(Date.now() - 60_000).toISOString());
    await save("order_update", "Here", new Date().toISOString());
    const list = async (sent?: string) => (await call(customerWords, s.admin, sent ? { sent } : {}) as unknown as { words: { id: string; title: string; phone: string }[] }).words;
    const [now, ...rest] = await list();
    expect([now, rest]).toMatchObject([{ title: "Here", phone: "+910000000000" }, []]);
    expect(await call(getOfficeQueue, s.admin, {})).toMatchObject({ customersToTell: 1 });
    expect(await list(now!.id)).toEqual([]);
    expect(await list()).toEqual([]);
    await expect(call(customerWords, s.staff, {})).rejects.toThrow();
    await db.collection("customers").doc(c.id).update({ appSince: new Date().toISOString() });
    expect((await save("order_update", "Again", new Date().toISOString())).toTell).toBeUndefined();
  });
});

describe("the shelf", () => {
  it("the last one goes to one customer, the other is asked to order, and a cancelled one goes back by itself", async () => {
    const s = await studio(1);
    expect(await s.supply()).toBe("stock");
    const both = await Promise.allSettled([inStock(s), inStock(s)]);
    const won = both.flatMap((r) => (r.status === "fulfilled" ? [r.value] : [])), lost = both.flatMap((r) => (r.status === "rejected" ? [r.reason as { details?: unknown }] : []));
    expect([won.length, lost.length]).toEqual([1, 1]);
    expect(lost[0]).toMatchObject({ details: { code: "must_order", serviceId: s.film } });
    expect(await s.shelf()).toMatchObject({ cars: 1, held: 1 });
    expect(await s.supply()).toBe("order");
    await expect(call(saveProductStock, s.admin, { do: "save", serviceId: s.film, cars: 0 })).rejects.toThrow(/kept for bookings/);
    await expect(call(saveProductStock, s.admin, { do: "stop", serviceId: s.film })).rejects.toThrow(/kept for a booking/);
    await sweepExpiredBookingHolds(db, Date.now() + 20 * 60_000);
    expect(await s.shelf()).toMatchObject({ cars: 1, held: 0 });
    expect(await s.supply()).toBe("stock");
    const c = await s.customer();
    await expect(call(orderProduct, c.auth, orderData(s, c))).rejects.toThrow(/in stock/);
  });

  it("vendors, costs and counts are the Office's only", async () => {
    const s = await studio(2), { vendor } = await call(saveVendor, s.admin, { name: "Fixture Films", phone: "+910000000001", brands: ["Fixture"], usualDays: 6, active: true }) as unknown as { vendor: { id: string } };
    await call(saveProductStock, s.admin, { do: "save", serviceId: s.film, vendorId: vendor.id, costPaise: 4_000_000, tellMeAt: 2, lastDate: "2028-01-31" });
    expect(await s.shelf()).toMatchObject({ cars: 2, vendorId: vendor.id, costPaise: 4_000_000 });
    await call(saveProductStock, s.admin, { do: "ordered", serviceId: s.film, cars: 3, expectedDate: day(6) });
    await call(saveProductStock, s.admin, { do: "received", serviceId: s.film, cars: 2 });
    expect(await s.shelf()).toMatchObject({ cars: 4, onTheWay: { cars: 1 } });
    await expect(call(saveProductStock, s.admin, { do: "save", serviceId: s.wash, cars: 2 })).rejects.toThrow(/does not use a product/);
    for (const fn of [saveVendor, saveProductStock, getOrdersDesk]) await expect(call(fn, s.staff, {})).rejects.toThrow();
  });
});
