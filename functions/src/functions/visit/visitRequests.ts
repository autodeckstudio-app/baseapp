// Book a visit (owner flow, 3 Dec 2026). The customer picks one or more services, a day and a time window, and
// brings the car in. Work priced by quote starts with a free inspection. A request holds no bay, slot, price or
// work permission: it puts the car on the studio's Expected list. When the car arrives, staff check it in and the
// existing walk-in (one service) or visit estimate (several) takes over.
import { createHash } from "node:crypto";
import { z } from "zod";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, type Transaction, type Firestore } from "firebase-admin/firestore";
import {
  VISIT_PROBLEM_MAX,
  VISIT_SERVICES_MAX,
  VISIT_WINDOWS,
  VISIT_WINDOW_ISSUE_TEXT,
  canPlanVisit,
  createInspectionJourney,
  visitDays,
  visitWindowIssue,
  type Service,
  type StudioConfig,
  type VisitRequestRead,
  type VisitRequestStatus,
  type VisitWindow,
} from "@autodeck/core";
import { extractUser, extractCustomerUser, assertRole } from "../../middleware/auth.js";
import { requireCustomerDocId } from "../../lib/customer-identity.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { validate } from "../../middleware/validate.js";
import { utcToLocalDate, utcToLocalTime } from "../../lib/schedule.js";
import { hoursAgreement } from "../booking/serviceQuoteJourney.js";

const options = { region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() };
export const VISIT_REQUESTS = "visitRequests";
const LOAD = "visitWindowLoad";
const id = z.string().min(1).max(120).regex(/^[A-Za-z0-9_-]+$/);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const windowName = z.enum(VISIT_WINDOWS);

type Row = Omit<VisitRequestRead, never> & { tenantId: string; sourceHash: string; lastOperationId: string | null };
const digest = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
const view = (r: Row): VisitRequestRead => ({
  id: r.id,
  studioId: r.studioId,
  customerId: r.customerId,
  vehicleId: r.vehicleId,
  lines: r.lines,
  customerName: r.customerName,
  customerPhone: r.customerPhone,
  vehicleLabel: r.vehicleLabel,
  day: r.day,
  window: r.window,
  problem: r.problem,
  status: r.status,
  version: r.version,
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
});
const loadRef = (db: Firestore, tenantId: string, studioId: string, d: string, w: VisitWindow) =>
  db.collection(LOAD).doc(`${tenantId}__${studioId}__${d}__${w}`);
async function readLoad(tx: Transaction, ref: FirebaseFirestore.DocumentReference) {
  const n = (await tx.get(ref)).data()?.["count"];
  return typeof n === "number" && Number.isSafeInteger(n) && n > 0 ? n : 0;
}
function studioNow(cfg: StudioConfig) {
  const now = new Date();
  return { today: utcToLocalDate(now, cfg.timezone), nowTime: utcToLocalTime(now, cfg.timezone) };
}

const start = z
  .object({
    operationId: z.string().uuid(),
    studioId: id,
    vehicleId: id,
    serviceIds: z.array(id).min(1).max(VISIT_SERVICES_MAX),
    day,
    window: windowName,
    problem: z.string().trim().max(VISIT_PROBLEM_MAX).optional(),
  })
  .strict();

/** Customer: plan a visit for one car. One open plan per car; a full or closed window is refused. */
export const requestVisit = onCall(options, async (request) => {
  const user = extractCustomerUser(request);
  assertRole(user, "customer");
  const d = validate(start, request.data);
  if (new Set(d.serviceIds).size !== d.serviceIds.length) throw new HttpsError("invalid-argument", "Choose each service once.");
  await enforceRateLimit(subjectFrom(user), "quote.create");
  const db = getFirestore();
  const tenantId = user.claims.tenantId;
  const customerId = await requireCustomerDocId(db, "customers", tenantId, user.uid);
  const requestId = "visitreq_" + digest([tenantId, customerId, d.operationId]);
  const ref = db.collection(VISIT_REQUESTS).doc(requestId);
  const sourceHash = digest([d.studioId, d.vehicleId, [...d.serviceIds].sort(), d.day, d.window, d.problem ?? ""]);
  return db.runTransaction(async (tx) => {
    const old = (await tx.get(ref)).data() as Row | undefined;
    if (old) {
      if (old.customerId !== customerId || old.tenantId !== tenantId || old.sourceHash !== sourceHash)
        throw new HttpsError("already-exists", "This request saved a different visit.");
      return view(old);
    }
    const [c, v, config, ...snaps] = await Promise.all([
      tx.get(db.collection("customers").doc(customerId)),
      tx.get(db.collection("vehicles").doc(d.vehicleId)),
      tx.get(db.collection("studioConfig").doc(d.studioId)),
      ...d.serviceIds.map((s) => tx.get(db.collection("services").doc(s))),
    ]);
    const customer = c!.data(),
      car = v!.data();
    if (
      !c!.exists || customer?.["tenantId"] !== tenantId || customer?.["authUid"] !== user.uid || customer?.["deletedAt"] ||
      !v!.exists || car?.["tenantId"] !== tenantId || car?.["ownerId"] !== customerId || car?.["deletedAt"]
    )
      throw new HttpsError("permission-denied", "Choose a current car on your account.");
    const cfg = config!.data() as StudioConfig | undefined;
    if (!cfg || cfg.tenantId !== tenantId) throw new HttpsError("failed-precondition", "Studio is unavailable.");
    const services = snaps.map((s, i) => (s.exists ? ({ ...s.data(), id: d.serviceIds[i] } as Service) : null));
    if (services.some((s) => !s || s.tenantId !== tenantId || !canPlanVisit(s)))
      throw new HttpsError("failed-precondition", "A selected service is no longer available. Refresh and choose again.");
    const open = await tx.get(
      db.collection(VISIT_REQUESTS).where("tenantId", "==", tenantId).where("vehicleId", "==", d.vehicleId).where("status", "==", "expected").limit(1),
    );
    if (!open.empty) throw new HttpsError("failed-precondition", "This car already has a planned visit. Change or cancel that one first.");
    const lRef = loadRef(db, tenantId, d.studioId, d.day, d.window);
    const booked = await readLoad(tx, lRef);
    const issue = visitWindowIssue({ day: d.day, window: d.window, ...studioNow(cfg), operatingHours: cfg.operatingHours, holidays: cfg.holidays ?? [], booked });
    if (issue) throw new HttpsError("failed-precondition", VISIT_WINDOW_ISSUE_TEXT[issue]);
    const now = new Date().toISOString();
    const row: Row = {
      id: requestId,
      tenantId,
      studioId: d.studioId,
      customerId,
      vehicleId: d.vehicleId,
      lines: services.map((s) => ({ serviceId: s!.id, name: s!.name, inspection: s!.priceOnRequest === true })),
      customerName: typeof customer?.["name"] === "string" ? customer["name"] : null,
      customerPhone: typeof customer?.["phone"] === "string" ? customer["phone"] : null,
      vehicleLabel: [car?.["make"], car?.["model"], car?.["registrationNumber"]].filter((x) => typeof x === "string" && x).join(" "),
      day: d.day,
      window: d.window,
      problem: d.problem ?? "",
      status: "expected",
      version: 1,
      createdAt: now,
      updatedAt: now,
      sourceHash,
      lastOperationId: null,
    };
    tx.create(ref, row);
    tx.set(lRef, { tenantId, studioId: d.studioId, day: d.day, window: d.window, count: booked + 1, updatedAt: now });
    // Plan step 5: a free inspection booked here creates the quote record the studio writes on the car,
    // so no garage quote starts from the old visit-draft path any more.
    const inspectionLines = services.filter((s) => s!.priceOnRequest === true);
    if (inspectionLines.length) {
      const agreement = hoursAgreement(cfg, Date.parse(now));
      for (const s of inspectionLines) {
        const quoteId = "quote_" + digest([requestId, s!.id]);
        const journey = createInspectionJourney(
          {
            id: quoteId,
            tenantId,
            studioId: d.studioId,
            customerId,
            scope: { serviceId: s!.id, productKey: null, vehicleId: d.vehicleId, coverage: s!.name },
            inspectionBookingId: requestId,
          },
          agreement,
          { uid: customerId, tenantId, role: "customer", studioIds: [] },
        );
        tx.create(db.collection("serviceQuoteJourneys").doc(quoteId), { ...journey, createdAt: now, updatedAt: now });
        writeAuditLog(tx, {
          action: "serviceQuote.inspection_booked",
          entityType: "ServiceQuote",
          entityId: quoteId,
          user,
          studioId: d.studioId,
          after: { phase: journey.phase, vehicleId: d.vehicleId, serviceId: s!.id, inspectionBookingId: requestId },
        });
      }
    }
    writeAuditLog(tx, {
      action: "visit.requested",
      entityType: "VisitRequest",
      entityId: ref.id,
      user,
      studioId: d.studioId,
      after: { serviceIds: d.serviceIds, vehicleId: d.vehicleId, day: d.day, window: d.window },
    });
    return view(row);
  });
});

/** Customer: which windows are open on the next days, so full or closed ones are not offered. */
export const getVisitWindows = onCall(options, async (request) => {
  const user = extractCustomerUser(request);
  assertRole(user, "customer");
  const d = validate(z.object({ studioId: id }).strict(), request.data);
  await enforceRateLimit(subjectFrom(user), "read.catalogue");
  const db = getFirestore();
  const cfg = (await db.collection("studioConfig").doc(d.studioId).get()).data() as StudioConfig | undefined;
  if (!cfg || cfg.tenantId !== user.claims.tenantId) throw new HttpsError("not-found", "Studio is unavailable.");
  const now = studioNow(cfg);
  const days = visitDays(now.today);
  const loads = await db.getAll(...days.flatMap((x) => VISIT_WINDOWS.map((w) => loadRef(db, cfg.tenantId, d.studioId, x, w))));
  const count = (i: number) => {
    const n = loads[i]?.data()?.["count"];
    return typeof n === "number" && n > 0 ? n : 0;
  };
  return {
    today: now.today,
    days: days.map((x, di) => ({
      day: x,
      windows: VISIT_WINDOWS.map((w, wi) => ({
        window: w,
        issue: visitWindowIssue({ day: x, window: w, ...now, operatingHours: cfg.operatingHours, holidays: cfg.holidays ?? [], booked: count(di * VISIT_WINDOWS.length + wi) }),
      })),
    })),
  };
});

/** Customer: their planned visits, newest first. */
export const getMyVisitRequests = onCall(options, async (request) => {
  const user = extractCustomerUser(request);
  assertRole(user, "customer");
  validate(z.object({}).strict(), request.data ?? {});
  await enforceRateLimit(subjectFrom(user), "read.catalogue");
  const db = getFirestore();
  const customerId = await requireCustomerDocId(db, "customers", user.claims.tenantId, user.uid);
  const rows = (
    await db.collection(VISIT_REQUESTS).where("tenantId", "==", user.claims.tenantId).where("customerId", "==", customerId).limit(100).get()
  ).docs.map((x) => x.data() as Row);
  rows.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  return { requests: rows.slice(0, 30).map(view) };
});

/** Studio and office: the cars expected on one day, by window. */
export const getExpectedVisits = onCall(options, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin", "superadmin");
  const d = validate(z.object({ studioId: id, day: day.optional() }).strict(), request.data);
  if (user.claims.role === "studio" && user.claims.studioId !== d.studioId) throw new HttpsError("permission-denied", "Another studio.");
  await enforceRateLimit(subjectFrom(user), "read.jobs");
  const db = getFirestore();
  const cfg = (await db.collection("studioConfig").doc(d.studioId).get()).data() as StudioConfig | undefined;
  if (!cfg || cfg.tenantId !== user.claims.tenantId) throw new HttpsError("not-found", "Studio is unavailable.");
  const target = d.day ?? studioNow(cfg).today;
  const rows = (
    await db.collection(VISIT_REQUESTS).where("tenantId", "==", cfg.tenantId).where("studioId", "==", d.studioId).where("day", "==", target).limit(200).get()
  ).docs.map((x) => x.data() as Row);
  const order = Object.fromEntries(VISIT_WINDOWS.map((w, i) => [w, i]));
  rows.sort((a, b) => order[a.window]! - order[b.window]! || (a.createdAt < b.createdAt ? -1 : 1));
  return { day: target, requests: rows.map(view) };
});

const change = z
  .object({
    id,
    expectedVersion: z.number().int().positive(),
    operationId: z.string().uuid(),
    action: z.enum(["withdraw", "arrived", "no_show"]),
  })
  .strict();
const TARGET: Record<z.infer<typeof change>["action"], Exclude<VisitRequestStatus, "expected">> = { withdraw: "withdrawn", arrived: "arrived", no_show: "no_show" };

/** Customer cancels; studio marks the car arrived or not come. Cancel and no-show free the window. */
export const updateVisitRequest = onCall(options, async (request) => {
  const user = extractUser(request);
  const d = validate(change, request.data);
  if (d.action === "withdraw") assertRole(user, "customer");
  else assertRole(user, "studio", "admin", "superadmin");
  await enforceRateLimit(subjectFrom(user), "quote.update");
  const db = getFirestore();
  const customerId = d.action === "withdraw" ? await requireCustomerDocId(db, "customers", user.claims.tenantId, extractCustomerUser(request).uid) : null;
  return db.runTransaction(async (tx) => {
    const ref = db.collection(VISIT_REQUESTS).doc(d.id);
    const row = (await tx.get(ref)).data() as Row | undefined;
    if (!row || row.tenantId !== user.claims.tenantId) throw new HttpsError("not-found", "Visit not found.");
    if ((d.action === "withdraw" && customerId !== row.customerId) || (user.claims.role === "studio" && user.claims.studioId !== row.studioId))
      throw new HttpsError("permission-denied", "This visit belongs to another account or studio.");
    const target = TARGET[d.action];
    if (row.lastOperationId === d.operationId) {
      if (row.status !== target) throw new HttpsError("already-exists", "This action saved a different result.");
      return view(row);
    }
    if (row.version !== d.expectedVersion || row.status !== "expected") throw new HttpsError("aborted", "This visit changed. Refresh before continuing.");
    const lRef = loadRef(db, row.tenantId, row.studioId, row.day, row.window);
    const booked = target === "arrived" ? 0 : await readLoad(tx, lRef);
    const now = new Date().toISOString();
    const next: Row = { ...row, status: target, version: row.version + 1, updatedAt: now, lastOperationId: d.operationId };
    tx.set(ref, next);
    if (target !== "arrived") tx.set(lRef, { count: Math.max(0, booked - 1), updatedAt: now }, { merge: true });
    writeAuditLog(tx, {
      action: `visit.request_${target}`,
      entityType: "VisitRequest",
      entityId: ref.id,
      user,
      studioId: row.studioId,
      before: { status: row.status },
      after: { status: target, version: next.version },
    });
    return view(next);
  });
});
