import { TENANT_ID } from '../../lib/tenant.js';
import {readPublicCatalogue} from './getPublicCatalogue.js';
import { readSupply } from "../../lib/product-stock.js";
import { customerCatalogueEligible, customerRatingPrivacy } from "@autodeck/core";
import { onCall, HttpsError, type CallableRequest } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { Service, VehicleCategory } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { assertTenant } from "../../middleware/auth.js";
import { enforcePublicRateLimit, enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { getServiceCatalogueSchema } from "../../schemas/service.js";
import { calculatePrice, taxFor } from "../../lib/pricing.js";
import { isSizePriced } from "@autodeck/core";
import { shouldEnforceAppCheck } from "../../lib/environment.js";

// The live customer menu belongs to this tenant. Signed-out visitors browse it.
export const GUEST_CATALOGUE_TENANT = TENANT_ID;

/** Display totals for list tiles, computed with the same engine bookings use. */
export function catalogueDisplayTotals(services: Service[], vehicleCategory: VehicleCategory): Record<string, number> {
  const displayTotals: Record<string, number> = {};
  for (const svc of services) {
    if (svc.priceOnRequest === true) continue;
    // A size-priced service whose document lacks this size's pricing row must not present
    // its flat base as if it were the size-adjusted price: omit the display total so the
    // tile falls back to "From <base>".
    if (isSizePriced(svc.category) && !(svc.vehicleCategoryPricing ?? []).some((r) => r.vehicleCategory === vehicleCategory)) continue;
    const breakdown = calculatePrice({
      basePrice: svc.basePrice,
      serviceCategory: svc.category,
      vehicleCategory,
      vehicleCategoryPricing: svc.vehicleCategoryPricing ?? [],
      currency: svc.currency,
      ...taxFor(null),
    });
    displayTotals[svc.id] = breakdown.total;
  }
  return displayTotals;
}

/**
 * Signed-out browsing: the same published customer menu (with prices) a signed-in
 * customer sees, rate-limited per IP. Staff-only options stay closed.
 */
async function guestCatalogue(request: CallableRequest) {
  const data = validate(getServiceCatalogueSchema, request.data);
  if (data.customerPublication || data.staffPublication || data.includeInactive) throw new HttpsError("unauthenticated", "Authentication required.");
  await enforcePublicRateLimit(request.rawRequest, "read.catalogue");
  const [published, supply] = await Promise.all([readPublicCatalogue(GUEST_CATALOGUE_TENANT), readSupply(getFirestore(), GUEST_CATALOGUE_TENANT)]);
  const services = published.services.filter((s) => data.category === undefined || s.category === data.category);
  const cataloguePublication = { publishId: published.publishId, hash: published.hash };
  return data.vehicleCategory === undefined
    ? { services, references: published.references, supply, cataloguePublication }
    : { services, references: published.references, supply, displayTotals: catalogueDisplayTotals(services, data.vehicleCategory), cataloguePublication };
}

export const getServiceCatalogue = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  if (!request.auth) return guestCatalogue(request);
  const user = extractUser(request);
  // Any authenticated user of the correct tenant can browse the catalogue
  assertTenant(user, user.claims.tenantId);

  const data = validate(getServiceCatalogueSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "read.catalogue");

  const db = getFirestore();
  const isAdmin = user.claims.role === "admin";
  if(data.customerPublication){
    if(!isAdmin||user.claims.tenantId!==TENANT_ID)throw new HttpsError('permission-denied','Admin publication readback required');
    const published=await readPublicCatalogue(user.claims.tenantId);
    return {services:published.services,references:published.references,cataloguePublication:{publishId:published.publishId,hash:published.hash}};
  }
  if(data.staffPublication&&user.claims.tenantId===TENANT_ID){const [published,supply]=await Promise.all([readPublicCatalogue(user.claims.tenantId),readSupply(db,user.claims.tenantId)]);return{supply,services:published.services.filter(s=>data.category===undefined||s.category===data.category),references:published.references,cataloguePublication:{publishId:published.publishId,hash:published.hash}};}
  if(data.includeInactive && !isAdmin) throw new HttpsError("permission-denied", "Staff catalogue access required");
  // Preserve existing indexed query shapes; no new tenant+order-only index is assumed.
  const queryFor=(active:boolean)=>{
    let query=db.collection(COLLECTIONS.services()).where("tenantId", "==", user.claims.tenantId).where("active", "==", active).orderBy("displayOrder", "asc");
    if(data.category !== undefined) query=query.where("category", "==", data.category);
    return query;
  };
  const pages=await Promise.all((data.includeInactive ? [true,false] : [true]).map(active=>queryFor(active).get()));
  // Missing-active historical records remain excluded, exactly as the old active/hidden readers did.
  const docs=pages.flatMap(page=>page.docs).sort((a,b)=>(a.data()["displayOrder"]??0)-(b.data()["displayOrder"]??0)||a.id.localeCompare(b.id));
  const privateMetadata = isAdmin ? new Map((await Promise.all(docs.map(doc=>db.collection(COLLECTIONS.servicePrivate()).doc(doc.id).get()))).filter(x=>x.exists).map(x=>[x.id,x.data()!])) : new Map();
  let services = docs.filter(doc => isAdmin || customerCatalogueEligible({id:doc.id},process.env["CATALOGUE_IDENTITY_HOLD_PREVIEW"] === "true")).map((doc) => {
    const svc = doc.data() as Service;
    if (isAdmin) {
      const metadata=privateMetadata.get(doc.id);
      const fields=metadata?.tenantId === user.claims.tenantId ? Object.fromEntries(["internalRating","internalNotes","priceBasis","priceBasisAt"].filter(key=>metadata[key]!==undefined).map(key=>[key,metadata[key]])) : {};
      return {...svc,...fields} as Service;
    }
    // Sources and pricing basis are admin-only; customers only learn whether a price is an estimate.
    const { internalNotes: _n, priceBasis, priceBasisAt: _a, ...rest } = svc;
    return customerRatingPrivacy({ ...rest, priceEstimate: svc.priceEstimate === true || /estimate/i.test(priceBasis ?? "") } as Service);
  });

  let references:Awaited<ReturnType<typeof readPublicCatalogue>>['references']|undefined;
  let cataloguePublication:{publishId:string;hash:string}|undefined;
  if(!isAdmin&&user.claims.tenantId===TENANT_ID){const published=await readPublicCatalogue(user.claims.tenantId);references=published.references;cataloguePublication={publishId:published.publishId,hash:published.hash};services=published.services.filter(s=>data.category===undefined||s.category===data.category);}

  // Display totals for list tiles, computed with the same engine bookings use while the
  // documents are already loaded. Replaces one calculateServicePrice round trip per visible
  // service on car-size selection. Booking confirm still prices server-side at write time.
  // Display totals for list tiles, computed while the documents are already loaded.
  // Booking confirm still prices server-side at write time.
  const displayTotals = data.vehicleCategory === undefined ? undefined : catalogueDisplayTotals(services, data.vehicleCategory);

  const supply = await readSupply(db, user.claims.tenantId);
  return displayTotals === undefined ? { services, references, supply, cataloguePublication } : { services, references, supply, displayTotals, cataloguePublication };
});
