// Office saves a service and it is live at once (owner, 28 Dec 2026): no draft, no review, no publish, no Google sheet.
// The service, the menu customers read and the audit line change in one transaction, so nobody ever sees half a change.
import { randomBytes } from "node:crypto";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";
import type { AuthorizedUser } from "@autodeck/auth";
import type { Service } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { writeAuditLog } from "../middleware/audit.js";
import type { SaveServicesInput } from "../schemas/service-save.js";
import { buildCustomerCatalogueSnapshot } from "./catalogue-customer-snapshot.js";
import { buildCatalogueDraft, type CatalogueDraft } from "./catalogue-draft.js";
import { clearsEnquiryMetadata, promoteReviewedService } from "./catalogue-service-promotion.js";

const ENQUIRY_ONLY = ["catalogueEntryKind", "referenceKey", "referenceGroup", "referenceSurface"];
const NEW_SERVICE = { warrantyDurationValue: null, warrantyDurationUnit: null, vehicleCategoryPricing: [], requiredBayType: "general", membershipWashEligible: false, priceOnRequest: false, coverageLevel: null, priceFrom: false, displayOrder: 0, currency: "INR", active: true } as const;
/** A publish from the old Publish button that stopped half way must not block the menu for ever. */
const OLD_PUBLISH_MS = 15 * 60_000;
const waits = (d: CatalogueDraft | undefined) => !!d && d.state !== "published" && d.state !== "discarded";

export async function saveServicesNow(db: Firestore, user: AuthorizedUser, input: SaveServicesInput, nowMs = Date.now()): Promise<{ serviceIds: string[] }> {
  const tenantId = user.claims.tenantId, now = new Date(nowMs).toISOString(), version = `save_${randomBytes(16).toString("hex")}`;
  const services = db.collection(COLLECTIONS.services()), drafts = db.collection(COLLECTIONS.catalogueDrafts());
  const items = input.items.map((i) => {
    try {
      const { payload } = buildCatalogueDraft({ id: version, tenantId, actor: user.uid, now, existing: null, input: { serviceId: i.serviceId, expectedServiceUpdatedAt: i.expectedUpdatedAt, expectedDraftVersion: 0, payload: i.payload } });
      return { ...i, payload, ref: services.doc(i.serviceId ?? `svc_${randomBytes(16).toString("hex")}`) };
    } catch { throw new HttpsError("invalid-argument", `${i.payload.name} needs its price and time before it can be saved.`); }
  });
  if (new Set(items.map((i) => i.ref.id)).size !== items.length) throw new HttpsError("invalid-argument", "The same service is in here twice.");
  const menuRef = db.collection(COLLECTIONS.catalogueCustomerSnapshots()).doc(tenantId), lockRef = db.collection(COLLECTIONS.cataloguePublishLocks()).doc(tenantId);

  await db.runTransaction(async (tx) => {
    const [menuSnap, lockSnap, stored, asked, ...old] = await Promise.all([
      tx.get(menuRef), tx.get(lockRef), Promise.all(items.map((i) => tx.get(i.ref))), Promise.all(input.removeDrafts.map((id) => tx.get(drafts.doc(id)))),
      ...items.filter((i) => i.serviceId).map((i) => tx.get(drafts.where("serviceId", "==", i.serviceId))),
    ]);
    const lock = lockSnap.data();
    const publishing = !!(lock?.["activePublishId"] || lock?.["activeSharedOperationId"]);
    if (publishing && nowMs - Date.parse(String(lock?.["updatedAt"] ?? "")) < OLD_PUBLISH_MS) throw new HttpsError("aborted", "The menu is being changed on another screen. Try again in a few minutes.");
    const changed = items.map((i, n) => {
      const was = stored[n]?.data() as Service | undefined;
      if (i.serviceId && (!was || was.tenantId !== tenantId)) throw new HttpsError("not-found", "This service was not found.");
      if (was && was.updatedAt !== i.expectedUpdatedAt) throw new HttpsError("aborted", `${was.name} was changed on another screen. Open it again to see it.`);
      const { internalRating, ...payload } = i.payload;
      const next = { ...(was ? {} : { ...NEW_SERVICE, createdAt: now }), ...promoteReviewedService(was, payload), id: i.ref.id, tenantId, updatedAt: now, catalogueVersion: version } as unknown as Service;
      return { ref: i.ref, was, next, payload, internalRating };
    });
    // The menu customers and the website read. Without one yet, they read the services themselves.
    const menu = menuSnap.data();
    if (menu && changed.length) {
      const ids = (menu["sourceIds"] ?? (menu["services"] as Service[]).map((s) => s.id)) as string[];
      const rows = (await Promise.all(ids.map((id) => tx.get(services.doc(id))))).flatMap((d) => (d.exists ? [d.data() as Service] : []));
      let fresh;
      try { fresh = buildCustomerCatalogueSnapshot({ tenantId, publishId: version, publishedAt: now, rows, changes: changed.map((c) => c.next) }); }
      catch { throw new HttpsError("failed-precondition", "Choose where it shows on the menu first, then save."); }
      tx.set(menuRef, fresh);
      tx.set(db.collection(COLLECTIONS.cataloguePublishedVersions()).doc(tenantId), { tenantId, publishId: version, completedAt: now });
    }
    if (publishing) tx.set(lockRef, { tenantId, activePublishId: null, activeSharedOperationId: null, updatedAt: now });
    for (const c of changed) {
      if (!c.was) tx.create(c.ref, c.next);
      else tx.update(c.ref, { ...c.payload, ...(clearsEnquiryMetadata(c.was, c.payload) ? Object.fromEntries(ENQUIRY_ONLY.map((k) => [k, FieldValue.delete()])) : {}), updatedAt: now, catalogueVersion: version });
      if (c.internalRating !== undefined) tx.set(db.collection(COLLECTIONS.servicePrivate()).doc(c.ref.id), { tenantId, internalRating: c.internalRating, updatedAt: now }, { merge: true });
      const facts = (s: Service) => ({ name: s.name, basePrice: s.basePrice, active: s.active });
      writeAuditLog(tx, { action: c.was ? "service.updated" : "service.created", entityType: "Service", entityId: c.ref.id, user, studioId: null, ...(c.was ? { before: facts(c.was) } : {}), after: facts(c.next) });
    }
    // Whatever waited for a saved service is answered by it, and the ones the owner let go leave the list. The records stay.
    const done = new Map([...asked, ...old.flatMap((q) => q.docs)].flatMap((d) => { const draft = d.data() as CatalogueDraft | undefined; return draft?.tenantId === tenantId && waits(draft) ? [[d.id, { ref: d.ref, version: draft.version }] as const] : []; }));
    for (const d of done.values()) tx.update(d.ref, { state: "discarded", reviewHash: null, version: d.version + 1, updatedBy: user.uid, updatedAt: now });
    if (done.size && !changed.length) writeAuditLog(tx, { action: "service.catalogue_draft_discarded", entityType: "CatalogueDraft", entityId: [...done.keys()][0] ?? version, user, studioId: null, after: { removed: done.size } });
  });
  return { serviceIds: items.map((i) => i.ref.id) };
}
