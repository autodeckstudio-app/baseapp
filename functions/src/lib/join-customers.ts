// One person, one record (owner, 28 Dec 2026). Two records of the same person become one: everything of the second is
// moved to the first in a single write, so it all moves or nothing does. What each record said before is kept, so
// Office can take them apart again.
import { createHash, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { getAuth } from "firebase-admin/auth";
import { getStorage } from "firebase-admin/storage";
import { FieldValue, type DocumentData, type DocumentReference, type DocumentSnapshot, type Firestore, type Transaction, type WriteBatch } from "firebase-admin/firestore";
import { contactEmail, type Customer, type Vehicle } from "@autodeck/core";
import type { AuthorizedUser } from "@autodeck/auth";
import { COLLECTIONS, SUBCOLLECTIONS } from "@autodeck/database";
import { writeAuditLog } from "../middleware/audit.js";
import type { JoinPlan } from "../schemas/customer.js";
import { firstSignIn } from "./app-customers.js";
import { REMOVED, SHARED } from "./test-records.js";

type Who = Customer & { authUid: string };
type Move = { ref: DocumentReference; at: DocumentSnapshot; was: DocumentData; now: DocumentData; what: string };
export interface JoinWork { keep: DocumentSnapshot | null; gone: DocumentSnapshot | null; login: string; person: DocumentData; moves: Map<string, Move>; claim: DocumentSnapshot | null; stops: string[] }

/** Where a customer is named outside the list of test-records.ts, or by another field. */
const ALSO: readonly (readonly [string, string])[] = [
  [COLLECTIONS.gifts(), "redeemedBy"], [COLLECTIONS.gifts(), "claimedBy"], [COLLECTIONS.memberships(), "invitedBy.customerId"], ["referralCodes", "customerId"], ["referralRedemptions", "friendId"],
  ["visitRequests", "customerId"], ["visitCoordinationRequests", "customerId"], [COLLECTIONS.carListingSubmissions(), "customerId"], [COLLECTIONS.cashReconciliations(), "customerId"],
  [COLLECTIONS.adminApprovalRequests(), "customerId"], [COLLECTIONS.pickupHandovers(), "customerId"], [COLLECTIONS.refundRequests(), "customerId"], [COLLECTIONS.paymentRefunds(), "customerId"], [COLLECTIONS.staffAlerts(), "customerId"], [COLLECTIONS.jobPerformedWork(), "ledger.scope.customerId"],
];
/** Moved by their own rule below, or they belong to the sign-in and stay with it. */
const OWN_RULE = new Set<string>([COLLECTIONS.customers(), COLLECTIONS.membershipClaims(), COLLECTIONS.notifications(), COLLECTIONS.accountDeletionRequests(), COLLECTIONS.claimChallenges(), COLLECTIONS.customerUidBindings()]);
/** Records sealed with the customer's id inside. They can never change, so the record that has them is the one that stays. */
const SEALED = [...SHARED.map((k) => (COLLECTIONS[k] as () => string)()), COLLECTIONS.consultQuoteApprovals(), COLLECTIONS.consultApprovedDeltas()];
const NAMES_PERSON = /(customerId|ownerId|sellerId|buyerId|friendId|customerDocId)$|^(redeemedBy|claimedBy)$/i;
const SHOWN = ["Cars", "Bookings", "Job cards", "Payments", "Bills", "Warranties", "Club plans", "Gifts", "Store orders", "Cars for sale", "Papers"];
const DONE = ["COMPLETED", "CANCELLED", "EXPIRED", "DELIVERED"];
const MOST = 2000;

const plain = (v: unknown): v is DocumentData => typeof v === "object" && v !== null && Object.getPrototypeOf(v) === Object.prototype;
/** The same record with every field that names the old one naming the new one, however deep it sits. */
function renamed(v: unknown, from: ReadonlySet<string>, to: string, key = ""): unknown {
  if (typeof v === "string") return NAMES_PERSON.test(key) && from.has(v) ? to : v;
  if (Array.isArray(v)) return v.map((x) => renamed(x, from, to, key));
  return plain(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, renamed(x, from, to, k)])) : v;
}
const usesApp = async (c: Who): Promise<boolean> => !!c.authUid && (c.appSince === undefined ? !!(await getAuth().getUser(c.authUid).then(firstSignIn, () => null)) : c.appSince !== null);

async function moves(db: Firestore, tenantId: string, from: readonly string[], to: string, login: string): Promise<Map<string, Move>> {
  const out = new Map<string, Move>(), ids = new Set(from);
  const add = (s: DocumentSnapshot, what: string, change: (d: DocumentData) => DocumentData) => {
    const data = s.data();
    if (!data || out.has(s.ref.path) || (data["tenantId"] && data["tenantId"] !== tenantId)) return;
    const next = change(data), keys = Object.keys(next).filter((k) => !isDeepStrictEqual(next[k], data[k]));
    if (keys.length) out.set(s.ref.path, { ref: s.ref, at: s, what, was: Object.fromEntries(keys.map((k) => [k, data[k]])), now: Object.fromEntries(keys.map((k) => [k, next[k]])) });
  };
  const rename = (d: DocumentData) => renamed(d, ids, to) as DocumentData;
  const listed = (Object.entries(REMOVED) as [keyof typeof REMOVED, { what: string; person?: string[]; copy?: true }][]).flatMap(([k, r]) => { const col = (COLLECTIONS[k] as () => string)(); return r.copy || OWN_RULE.has(col) ? [] : (r.person ?? []).map((f) => [col, f, r.what] as const); });
  const found = await Promise.all([...listed, ...ALSO.map(([c, f]) => [c, f, ""] as const)].map(async ([col, field, what]) => ({ what, docs: (await db.collection(col).where(field, "in", from).get()).docs })));
  for (const { what, docs } of found) for (const d of docs) add(d, what, rename);
  // What hangs below a record names the customer too: a car's protection, the work record of a job.
  const parents = found.flatMap((f) => f.docs).filter((d) => ["vehicles", "memberships", "jobs", "jobPerformedWork", "serviceQuoteJourneys"].includes(d.ref.parent.id));
  await Promise.all(parents.map(async (p) => { for (const col of await p.ref.listCollections()) for (const d of (await col.get()).docs) add(d, "", rename); }));
  // Alerts belong to the sign-in.
  const alerts = [...ids, to].filter((x) => x !== login);
  if (login && alerts.length) for (const d of (await db.collection(COLLECTIONS.notifications()).where("userId", "in", alerts).get()).docs) add(d, "", (n) => ({ ...n, userId: login }));
  return out;
}

/** The same car saved twice: the one without open work or papers is hidden. Both stay when both are still needed. */
async function hideSecondCar(db: Firestore, work: Map<string, Move>, keepId: string, now: string): Promise<void> {
  const live = (d: DocumentSnapshot) => !d.get("deletedAt");
  const mine = (await db.collection(COLLECTIONS.vehicles()).where("ownerId", "==", keepId).get()).docs.filter(live);
  const plate = (d: DocumentSnapshot) => String((d.data() as Vehicle).registrationNumber ?? "").replace(/[^a-z0-9]/gi, "").toUpperCase();
  for (const m of [...work.values()]) {
    if (m.ref.parent.id !== COLLECTIONS.vehicles() || !live(m.at) || !plate(m.at)) continue;
    const twin = mine.find((d) => plate(d) === plate(m.at));
    if (!twin) continue;
    const weigh = async (car: DocumentSnapshot) => {
      const of = async (col: string) => (await db.collection(col).where("vehicleId", "==", car.id).get()).docs;
      const [visits, jobs, cover, below] = await Promise.all([of(COLLECTIONS.bookings()), of(COLLECTIONS.jobs()), of(COLLECTIONS.warranties()), db.collection(SUBCOLLECTIONS.vehicleProtections(car.id)).get()]);
      return { needed: [...visits, ...jobs].some((v) => !DONE.includes(String(v.get("status")))) || cover.length + below.size > 0, n: visits.length + jobs.length };
    };
    const [a, b] = await Promise.all([weigh(twin), weigh(m.at)]);
    if (a.needed && b.needed) continue;
    const hide = b.needed || (!a.needed && b.n > a.n) ? twin : m.at, had = work.get(hide.ref.path);
    work.set(hide.ref.path, { ref: hide.ref, at: hide, what: had?.what ?? "", was: { ...had?.was, deletedAt: hide.get("deletedAt") ?? null }, now: { ...had?.now, deletedAt: now } });
  }
}

export async function findJoin(db: Firestore, tenantId: string, aId: string, bId: string): Promise<JoinWork> {
  const none: JoinWork = { keep: null, gone: null, login: "", person: {}, moves: new Map(), claim: null, stops: [] };
  const customers = db.collection(COLLECTIONS.customers());
  const [a, b] = await Promise.all([customers.doc(aId).get(), customers.doc(bId).get()]);
  if (aId === bId || [a, b].some((s) => !s.exists || s.get("tenantId") !== tenantId || s.get("deletedAt"))) return { ...none, stops: ["One of them is no longer in the list. Refresh and look again."] };
  const who = (s: DocumentSnapshot) => ({ ...s.data(), id: s.id }) as Who;
  const idsOf = (s: DocumentSnapshot) => [...new Set([s.id, who(s).authUid].filter(Boolean))];
  const any = async (cols: readonly string[], s: DocumentSnapshot, keep: (d: DocumentSnapshot) => boolean = () => true) => (await Promise.all(cols.map((c) => db.collection(c).where("customerId", "in", idsOf(s)).get()))).some((r) => r.docs.some((d) => (!d.get("tenantId") || d.get("tenantId") === tenantId) && keep(d)));
  const [appA, appB, sealA, sealB, clubA, clubB, leaveA, leaveB] = await Promise.all([
    usesApp(who(a)), usesApp(who(b)), any(SEALED, a), any(SEALED, b),
    ...[a, b].map((s) => any([COLLECTIONS.memberships()], s, (d) => ["active", "pending"].includes(String(d.get("status"))))),
    ...[a, b].map((s) => any([COLLECTIONS.accountDeletionRequests()], s, (d) => ["REQUESTED", "PROCESSING"].includes(String(d.get("status"))))),
  ]);
  const stops = [
    ...(appA && appB ? ["Each signs in with a different Google account. Keep both, or remove the one they do not use."] : []),
    ...(sealA && sealB ? ["Both have a visit with several services on one bill, or a price they agreed to. Those records cannot move."] : []),
    ...(clubA && clubB ? ["Both have a Club plan. End one of them first."] : []),
    ...(leaveA || leaveB ? ["One of them asked to delete the account. Wait until that is done."] : []),
  ];
  const older = who(a).createdAt <= who(b).createdAt;
  const aStays = sealA !== sealB ? sealA : appA !== appB ? appA : !!who(a).authUid !== !!who(b).authUid ? !!who(a).authUid : older;
  const [keep, gone] = aStays ? [a, b] : [b, a], k = who(keep), g = who(gone);
  if (stops.length) return { ...none, keep, gone, stops };

  // The one who uses the app knows their own name, email and settings best.
  const lead = (aStays ? appB : appA) ? g : k, other = lead === g ? k : g, login = (lead.authUid || k.authUid || g.authUid) ?? "", now = new Date().toISOString();
  const wish: DocumentData = {
    authUid: login, name: lead.name || other.name, phone: lead.phone || other.phone || "", email: contactEmail(lead) || contactEmail(other), notificationPrefs: lead.notificationPrefs,
    appSince: lead.appSince ?? null, createdAt: k.createdAt < g.createdAt ? k.createdAt : g.createdAt, notSameAs: [...new Set([...(k.notSameAs ?? []), ...(g.notSameAs ?? [])])].filter((x) => x !== k.id && x !== g.id),
  };
  const person = Object.fromEntries(Object.entries(wish).filter(([key, v]) => v !== undefined && !isDeepStrictEqual(v, k[key as keyof Who] ?? (key === "notSameAs" ? [] : undefined))));
  const work = await moves(db, tenantId, idsOf(gone), keep.id, login);
  await hideSecondCar(db, work, keep.id, now);
  const claim = await db.collection(COLLECTIONS.membershipClaims()).doc(`${tenantId}_${gone.id}`).get();
  if (work.size > MOST) stops.push("There is too much to move at once.");
  return { keep, gone, login, person, moves: work, claim: claim.exists ? claim : null, stops };
}

/** At sign-in: other records with this verified email that nobody uses in the app come along. Returns the record that stays. */
export async function joinByEmail(db: Firestore, tenantId: string, customerId: string, email: string, user: AuthorizedUser): Promise<string> {
  let mine = customerId;
  const same = (await db.collection(COLLECTIONS.customers()).where("email", "==", email).limit(10).get()).docs;
  for (const d of same) {
    const c = d.data() as Customer, own = same.find((x) => x.id === mine)?.data() as Customer | undefined;
    if (d.id === mine || c.tenantId !== tenantId || c.deletedAt || (c.authUid && c.appSince !== null) || c.notSameAs?.includes(mine) || own?.notSameAs?.includes(d.id)) continue;
    const work = await findJoin(db, tenantId, mine, d.id);
    if (work.stops.length || !work.keep) continue;
    await runJoin(db, tenantId, work, user);
    mine = work.keep.id;
  }
  return mine;
}

/** What Office sees first. The key changes when any of these records changes. */
export function joinPlan(w: JoinWork): JoinPlan {
  const side = (s: DocumentSnapshot | null) => ({ id: s?.id ?? "", name: String(s?.get("name") || "No name") });
  const by = new Map<string, number>();
  for (const m of w.moves.values()) if (SHOWN.includes(m.what) && !(m.now["deletedAt"] && !("ownerId" in m.now))) by.set(m.what, (by.get(m.what) ?? 0) + 1);
  const stamps = [w.keep, w.gone, ...[...w.moves.values()].map((m) => m.at)].map((s) => `${s?.ref.path}@${s?.updateTime?.valueOf() ?? ""}`).sort();
  return { keep: side(w.keep), gone: side(w.gone), counts: SHOWN.flatMap((what) => (by.has(what) ? [{ what, n: by.get(what)! }] : [])), stops: w.stops, key: createHash("sha256").update(stamps.join("\n")).digest("hex"), joinId: null };
}

const copyId = (joinId: string, path: string) => `${joinId}_${createHash("sha256").update(path).digest("hex").slice(0, 24)}`;
const log = (batch: WriteBatch, entry: Parameters<typeof writeAuditLog>[1]) => writeAuditLog(batch as unknown as Transaction, entry);

export async function runJoin(db: Firestore, tenantId: string, w: JoinWork, user: AuthorizedUser): Promise<string> {
  const { keep, gone } = w;
  if (!keep || !gone || w.stops.length) throw new Error(w.stops[0] ?? "Nothing to join.");
  const copies = db.collection(COLLECTIONS.cleanupSnapshots()), head = copies.doc(), now = new Date().toISOString();
  const person: DocumentData = { ...w.person, updatedAt: now };
  // The licence photo is kept in a folder named after its customer.
  const licence = String(gone.get("licensePhotoUrl") ?? "");
  if (licence && !keep.get("licensePhotoUrl")) {
    const to = `${tenantId}/customers/${keep.id}/licence.${randomUUID()}.${licence.split(".").pop()}`;
    if (await getStorage().bucket().file(licence).copy(getStorage().bucket().file(to)).then(() => true, () => false)) person["licensePhotoUrl"] = to;
  }
  const put = (batch: WriteBatch, all: Iterable<Move>) => {
    for (const m of all) {
      batch.set(copies.doc(copyId(head.id, m.ref.path)), { kind: "join_record", joinId: head.id, keepId: keep.id, tenantId, path: m.ref.path, was: m.was, now: m.now, createdAt: now });
      batch.update(m.ref, m.now, { lastUpdateTime: m.at.updateTime! });
    }
  };
  const batch = db.batch();
  put(batch, w.moves.values());
  batch.set(head, {
    kind: "customer_join", tenantId, keepId: keep.id, goneId: gone.id, names: [String(keep.get("name") || "No name"), String(gone.get("name") || "No name")], gone: gone.data()!,
    was: Object.fromEntries(Object.keys(person).filter((k) => keep.get(k) !== undefined).map((k) => [k, keep.get(k)])), now: person, ...(w.claim ? { claim: w.claim.data() } : {}), state: "joined", by: user.uid, createdAt: now,
  });
  batch.update(keep.ref, person, { lastUpdateTime: keep.updateTime! });
  batch.delete(gone.ref, { lastUpdateTime: gone.updateTime! });
  // The Club plan on hold is found by the customer's id.
  if (w.claim) { batch.delete(w.claim.ref); if ([...w.moves.values()].some((m) => m.ref.id === w.claim!.get("membershipId"))) batch.set(db.collection(COLLECTIONS.membershipClaims()).doc(`${tenantId}_${keep.id}`), { ...w.claim.data(), customerId: keep.id }); }
  for (const id of [keep.id, gone.id]) batch.delete(db.collection(COLLECTIONS.staffAlerts()).doc(`customer_nogmail_${id}`));
  log(batch, { action: "customer.joined", entityType: "Customer", entityId: keep.id, user, studioId: null, after: { name: String(person["name"] ?? keep.get("name") ?? "") }, metadata: { joinId: head.id, goneId: gone.id, records: w.moves.size } });
  await batch.commit();
  // Something saved for the old record in the same moment follows it.
  const late = await moves(db, tenantId, [gone.id, ...(w.login === gone.get("authUid") || !gone.get("authUid") ? [] : [String(gone.get("authUid"))])], keep.id, w.login);
  if (late.size) { const more = db.batch(); put(more, late.values()); await more.commit(); }
  return head.id;
}

/** Takes two joined records apart: each record goes back to whom it belonged. Anything new since then stays where it is. */
export async function separate(db: Firestore, tenantId: string, joinId: string, user: AuthorizedUser): Promise<string | null> {
  const head = await db.collection(COLLECTIONS.cleanupSnapshots()).doc(joinId).get(), h = head.data();
  if (!h || h["tenantId"] !== tenantId || h["kind"] !== "customer_join") return "Nothing to take apart.";
  if (h["state"] === "separated") return null;
  const customers = db.collection(COLLECTIONS.customers()), keep = await customers.doc(h["keepId"]).get(), gone = await customers.doc(h["goneId"]).get();
  if (!keep.exists || keep.get("deletedAt")) return "This customer has since been joined or removed. Take that apart first.";
  if (gone.exists) return "The second record is already back.";
  const rows = (await db.collection(COLLECTIONS.cleanupSnapshots()).where("joinId", "==", joinId).get()).docs.filter((d) => d.get("tenantId") === tenantId && d.get("kind") === "join_record");
  const batch = db.batch(), now = new Date().toISOString();
  const back = (current: DocumentSnapshot, was: DocumentData, set: DocumentData): DocumentData => Object.fromEntries(Object.keys(set).filter((k) => isDeepStrictEqual(current.get(k), set[k])).map((k) => [k, k in was ? was[k] : FieldValue.delete()]));
  const at = rows.length ? await db.getAll(...rows.map((d) => db.doc(String(d.get("path"))))) : [];
  rows.forEach((d, i) => { const s = at[i]!; if (!s.exists) return; const patch = back(s, d.get("was"), d.get("now")); if (Object.keys(patch).length) batch.update(s.ref, patch, { lastUpdateTime: s.updateTime! }); });
  batch.update(keep.ref, { ...back(keep, h["was"], h["now"]), updatedAt: now, notSameAs: [...new Set([...(keep.get("notSameAs") ?? []), h["goneId"]])] }, { lastUpdateTime: keep.updateTime! });
  batch.create(gone.ref, { ...h["gone"], updatedAt: now, notSameAs: [...new Set([...(h["gone"].notSameAs ?? []), keep.id])] });
  if (h["claim"]) { batch.set(db.collection(COLLECTIONS.membershipClaims()).doc(`${tenantId}_${h["goneId"]}`), h["claim"]); batch.delete(db.collection(COLLECTIONS.membershipClaims()).doc(`${tenantId}_${keep.id}`)); }
  batch.update(head.ref, { state: "separated" });
  log(batch, { action: "customer.separated", entityType: "Customer", entityId: keep.id, user, studioId: null, after: { name: String(keep.get("name") ?? "") }, metadata: { joinId, goneId: h["goneId"] } });
  await batch.commit();
  return null;
}
