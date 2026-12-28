// Office Today, Clear old ones: every buyer, car for sale, paper and film that waits, by name. The owner ticks the ones
// that were never real and removeTestRecords takes them out with a copy. Nothing about money or a car in the studio is here.
import { onCall } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { listingStatusNow, vehicleSnapshotLabel, type CarLead, type CarListing, type Vehicle } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { waitingFilms, waitingPapers } from "../../lib/waiting-records.js";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { getWaitingRecordsSchema, type WaitingRecord } from "../../schemas/test-data.js";

const PAPER: Record<string, string> = { RC: "RC book", INSURANCE: "Insurance", PUC: "PUC", FASTAG: "FASTag" };
const FILM: Record<string, string> = { ceramic: "Ceramic coating", ppc: "PPC", pps: "PPS", ppf: "PPF" };
const GONE = "Its car was removed";
const forSale = (l: Partial<CarListing> | undefined) => (l ? [l.year, l.make, l.model].filter(Boolean).join(" ") : "");
const carWords = (v: Vehicle | null) => (v ? [vehicleSnapshotLabel(v), v.registrationNumber].filter(Boolean).join(", ") : GONE);

export const getWaitingRecords = onCall({ region: "asia-south1", invoker: "public", enforceAppCheck: shouldEnforceAppCheck() }, async (request): Promise<{ items: WaitingRecord[] }> => {
  const user = extractUser(request);
  assertRole(user, "admin");
  validate(getWaitingRecordsSchema, request.data ?? {});
  await enforceRateLimit(subjectFrom(user), "office.records");
  const db = getFirestore(), tenantId = user.claims.tenantId;
  const mine = (name: string) => db.collection(name).where("tenantId", "==", tenantId);
  const [cars, leads, papers, films] = await Promise.all([
    mine(COLLECTIONS.carListings()).where("status", "in", ["pending", "live", "reserved"]).get(),
    mine(COLLECTIONS.carLeads()).where("status", "==", "new").get(),
    waitingPapers(db, tenantId), waitingFilms(db, tenantId),
  ]);
  const wanted = [...new Set(leads.docs.map((d) => String(d.get("listingId") ?? "")).filter(Boolean))].map((id) => db.collection(COLLECTIONS.carListings()).doc(id));
  const listing = new Map((wanted.length ? await db.getAll(...wanted) : []).map((d) => [d.id, d.data() as CarListing | undefined]));
  const at = (d: { get: (f: string) => unknown }) => String(d.get("createdAt") ?? "");
  const items: WaitingRecord[] = [
    ...cars.docs.flatMap((d): WaitingRecord[] => {
      const l = d.data() as CarListing, now = listingStatusNow(l, Date.now());
      return now === "pending" || now === "expired" ? [{ kind: "listing", id: d.id, vehicleId: null, title: forSale(l) || "A car", sub: now === "expired" ? "For sale, time over" : "For sale, waiting for your yes", at: at(d), gone: false }] : [];
    }),
    ...leads.docs.map((d): WaitingRecord => {
      const lead = d.data() as CarLead, car = forSale(listing.get(lead.listingId));
      return { kind: "lead", id: d.id, vehicleId: null, title: lead.buyerName || "A buyer", sub: car ? `${lead.kind === "report" ? "Reported" : "Wants"} ${car}` : GONE, at: at(d), gone: !car };
    }),
    ...papers.map(({ doc, vehicleId, car }): WaitingRecord => ({ kind: "paper", id: doc.id, vehicleId, title: PAPER[String(doc.get("kind"))] ?? "Other paper", sub: carWords(car), at: at(doc), gone: !car })),
    ...films.map(({ doc, vehicleId, car }): WaitingRecord => ({ kind: "film", id: doc.id, vehicleId, title: FILM[String(doc.get("kind"))] ?? "Film or coating", sub: carWords(car), at: at(doc), gone: !car })),
  ];
  return { items: items.sort((a, b) => Number(b.gone) - Number(a.gone) || a.at.localeCompare(b.at)) };
});
