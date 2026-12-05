// Office enters a service that was done in the past and gets its invoice.
// Admin only. One job already DELIVERED on the service date, one invoice dated that day (normal numbering, PDF trigger),
// and a payment when it was paid. The amount is typed for this entry only: it never touches the catalogue or any price.
// No booking, no bay or slot, no customer notice, no online payment. Marked pastService on the job and the invoice, and audit-logged.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { Customer, Payment, PriceBreakdown, Service, ServiceJob, StudioConfig, Vehicle } from "@autodeck/core";
import { customerServiceName } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { createPastServiceSchema } from "../../schemas/job.js";
import { taxFor } from "../../lib/pricing.js";
import { prepareJobInvoice } from "../../lib/job-invoice.js";
import { utcToLocalDate } from "../../lib/schedule.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";

const EARLIEST = "2024-01-01";

export const createPastService = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin", "superadmin");
  const data = validate(createPastServiceSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "job.walkinCreate");

  const db = getFirestore();
  const [serviceSnap, configSnap, vehicleSnap, customerSnap] = await Promise.all([
    db.collection(COLLECTIONS.services()).doc(data.serviceId).get(),
    db.collection(COLLECTIONS.studioConfig()).doc(data.studioId).get(),
    db.collection(COLLECTIONS.vehicles()).doc(data.vehicleId).get(),
    db.collection(COLLECTIONS.customers()).doc(data.customerId).get(),
  ]);
  if (!serviceSnap.exists) throw new HttpsError("not-found", "Service not found.");
  if (!configSnap.exists) throw new HttpsError("not-found", "Studio not found.");
  if (!vehicleSnap.exists) throw new HttpsError("not-found", "Car not found.");
  if (!customerSnap.exists) throw new HttpsError("not-found", "Customer not found.");
  const service = serviceSnap.data() as Service;
  const config = configSnap.data() as StudioConfig;
  const vehicle = vehicleSnap.data() as Vehicle;
  const customer = customerSnap.data() as Customer;
  assertTenant(user, service.tenantId);
  assertTenant(user, config.tenantId);
  assertTenant(user, vehicle.tenantId);
  assertTenant(user, customer.tenantId);
  if (vehicle.ownerId !== data.customerId) throw new HttpsError("failed-precondition", "That car does not belong to this customer.");
  if (vehicle.deletedAt) throw new HttpsError("failed-precondition", "Restore this car before adding a service to it.");

  const now = new Date();
  const nowIso = now.toISOString();
  const today = utcToLocalDate(now, config.timezone);
  if (data.serviceDate > today) throw new HttpsError("failed-precondition", "The service date cannot be in the future.");
  if (data.serviceDate < EARLIEST) throw new HttpsError("failed-precondition", "The service date is too far back. The earliest allowed is 1 Jan 2024.");
  if (Number.isNaN(Date.parse(`${data.serviceDate}T00:00:00Z`))) throw new HttpsError("invalid-argument", "That is not a valid date.");
  // Noon on the service date in the studio's day, kept in UTC. Used for the job and invoice dates.
  const serviceAt = new Date(`${data.serviceDate}T12:00:00+05:30`).toISOString();

  // The typed amount is the total the customer paid, tax included. Split it with the studio's tax rate.
  const tax = taxFor(config);
  const subtotal = tax.taxRatePercent > 0 ? Math.round((data.amountPaise * 100) / (100 + tax.taxRatePercent)) : data.amountPaise;
  const taxPaise = data.amountPaise - subtotal;
  const priceBreakdown: PriceBreakdown = {
    vehicleCategory: vehicle.category ?? "sedan",
    basePrice: subtotal,
    scopeAdjustment: 0,
    addOns: [],
    subtotal,
    membershipDiscount: null,
    membershipDiscountPercent: null,
    pickupFee: 0,
    dropFee: 0,
    taxRatePercent: tax.taxRatePercent,
    taxDescription: tax.taxDescription,
    tax: taxPaise,
    total: data.amountPaise,
    currency: config.currency,
  };

  const paid = data.method !== "unpaid";
  const jobRef = db.collection(COLLECTIONS.jobs()).doc();
  const paymentRef = db.collection(COLLECTIONS.payments()).doc();
  const note = data.note?.trim() || null;
  const meta = { onBehalfOf: data.customerId, pastService: true };

  return db.runTransaction(async (tx) => {
    const job: ServiceJob = {
      id: jobRef.id,
      tenantId: user.claims.tenantId,
      studioId: data.studioId,
      bookingId: null,
      customerId: data.customerId,
      vehicleId: data.vehicleId,
      serviceId: data.serviceId,
      lines: [{ serviceId: data.serviceId, name: customerServiceName(service.name), price: subtotal, durationMinutes: service.estimatedDurationMinutes }],
      bayId: "",
      assignedEmployeeId: null,
      status: "DELIVERED",
      statusHistory: [{ status: "DELIVERED", changedAt: nowIso, changedBy: user.uid, notes: `Past service entered by the office for ${data.serviceDate}.` }],
      scheduledAt: serviceAt,
      scheduledDate: data.serviceDate,
      estimatedEndAt: serviceAt,
      estimatedEndDate: data.serviceDate,
      estimatedDurationMinutes: service.estimatedDurationMinutes,
      studioNotes: note,
      additionalWorkDelta: 0,
      priceBreakdown,
      totalAmount: data.amountPaise,
      paymentStatus: paid ? "paid" : "unpaid",
      isWalkIn: true,
      pastService: { serviceDate: data.serviceDate, enteredAt: nowIso, enteredBy: user.uid, note },
      createdAt: nowIso,
      updatedAt: nowIso,
      sealedAt: serviceAt,
    };

    // Reads (invoice prepare) before any write.
    const prepared = await prepareJobInvoice(db, tx, job, paid ? paymentRef.id : null);
    if (prepared.existing) throw new HttpsError("already-exists", "An invoice already exists for this job.");
    const invoice = { ...prepared.invoice, pastService: true, issuedAt: serviceAt };
    // An unpaid past invoice is still issued: the work was done and billed.
    invoice.status = "issued";

    tx.set(jobRef, job);
    tx.set(prepared.invoiceRef, invoice);
    if (paid) {
      const payment: Payment = {
        id: paymentRef.id,
        tenantId: job.tenantId,
        studioId: job.studioId,
        targetType: "job",
        jobId: job.id,
        bookingId: null,
        membershipId: null,
        customerId: job.customerId,
        amount: data.amountPaise,
        currency: priceBreakdown.currency,
        method: data.method as "cash" | "upi_manual" | "bank_transfer",
        status: "completed",
        razorpayPaymentLinkId: null,
        razorpayPaymentId: null,
        razorpayOrderId: null,
        razorpayRefundId: null,
        refundAmount: null,
        manualReference: data.manualReference ?? null,
        recordedBy: user.uid,
        invoiceId: prepared.invoiceRef.id,
        providerEventId: null,
        completedAt: nowIso,
        failedAt: null,
        cancelledAt: null,
        refundedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      tx.set(paymentRef, payment);
      writeAuditLog(tx, { action: "payment.completed", entityType: "Payment", entityId: paymentRef.id, user, studioId: job.studioId, after: { method: data.method, amount: data.amountPaise, status: "completed", invoiceId: prepared.invoiceRef.id, metadata: meta } });
    }
    writeAuditLog(tx, { action: "job.past_service_created", entityType: "ServiceJob", entityId: jobRef.id, user, studioId: job.studioId, after: { serviceId: data.serviceId, customerId: data.customerId, vehicleId: data.vehicleId, serviceDate: data.serviceDate, totalAmount: data.amountPaise, paid, metadata: meta } });
    writeAuditLog(tx, { action: "invoice.issued", entityType: "Invoice", entityId: prepared.invoiceRef.id, user, studioId: job.studioId, after: { invoiceNumber: invoice.invoiceNumber, total: invoice.total, status: "issued", metadata: meta } });
    return { jobId: jobRef.id, invoiceId: prepared.invoiceRef.id, invoiceNumber: invoice.invoiceNumber, paymentId: paid ? paymentRef.id : null };
  });
});
