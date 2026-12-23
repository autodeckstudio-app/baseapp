// A customer opens their invoice from a shared link that carries only its number. Customers only, and only
// their own: another customer's number answers "not found", the same as a number that does not exist.
// Visit invoices (one visit, one invoice) have no client read rule, so this is the only way to find one by number.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { requireCustomerDocId } from "../../lib/customer-identity.js";
import { findMyInvoiceSchema, findMyInvoiceResponseSchema, type FindMyInvoiceResponse } from "../../schemas/invoice.js";

const notFound = () => new HttpsError("not-found", "We could not find this invoice on your account.");

export const findMyInvoice = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request): Promise<FindMyInvoiceResponse> => {
  const user = extractUser(request);
  assertRole(user, "customer");
  const { invoiceNumber } = validate(findMyInvoiceSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "read.myInvoice");
  const db = getFirestore();
  const tenantId = user.claims.tenantId;
  const customerId = await requireCustomerDocId(db, COLLECTIONS.customers(), tenantId, user.uid);
  const byNumber = (collection: string) => db.collection(collection)
    .where("tenantId", "==", tenantId).where("customerId", "==", customerId).where("invoiceNumber", "==", invoiceNumber).limit(2).get();
  const [visit, job] = await Promise.all([byNumber(COLLECTIONS.visitInvoices()), byNumber(COLLECTIONS.invoices())]);
  const visitDoc = visit.docs.find((d) => d.data()["kind"] === "shared_visit_invoice" && d.data()["status"] === "issued");
  if (visitDoc) return findMyInvoiceResponseSchema.parse({ kind: "visit", invoiceId: visitDoc.id });
  const jobDoc = job.docs.find((d) => d.data()["status"] !== "draft");
  if (jobDoc) return findMyInvoiceResponseSchema.parse({ kind: "job", invoiceId: jobDoc.id });
  throw notFound();
});
