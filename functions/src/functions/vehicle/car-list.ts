// "Other": a car, model or colour that is not on the list is typed by hand. The office checks it once here, and from
// then on every app and the server offer it like any other car, with its size.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { logger } from "firebase-functions/v2";
import { CAR_PAINTS, STAFF_SEGMENTS, carPaint, findCarModel, squashCar, type CarAddition, type CarRequest, type Vehicle } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { decideCarRequestSchema, getCarListSchema, getCarRequestsSchema } from "../../schemas/car-list.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { forgetAddedCars, loadAddedCars } from "../../lib/car-list.js";
import { sharedPicturePath } from "../../lib/car-picture-ticket.js";

const options = { region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() } as const;
type Stored = CarRequest & { tenantId: string; status: "new" | "added" | "ignored"; sizedByCustomer?: string[] };

/** Every signed-in app: what the office added to the built-in list. */
export const getCarList = onCall(options, async (request): Promise<{ added: CarAddition[] }> => {
  const user = extractUser(request);
  assertRole(user, "customer", "studio", "admin");
  validate(getCarListSchema, request.data ?? {});
  await enforceRateLimit(subjectFrom(user), "carList.read");
  return { added: await loadAddedCars(getFirestore(), user.claims.tenantId) };
});

/** The office: typed cars and colours waiting, most asked for first. */
export const getCarRequests = onCall(options, async (request): Promise<{ requests: CarRequest[] }> => {
  const user = extractUser(request);
  assertRole(user, "admin");
  validate(getCarRequestsSchema, request.data ?? {});
  await enforceRateLimit(subjectFrom(user), "carList.read");
  const rows = await getFirestore().collection(COLLECTIONS.carRequests()).where("tenantId", "==", user.claims.tenantId).where("status", "==", "new").limit(200).get();
  const requests = rows.docs.map((d) => d.data() as Stored).map(({ id, kind, make, model, colour, paint, year, sizeKey, times, firstSeenAt }): CarRequest =>
    ({ id, kind, make, model, ...(colour ? { colour, paint: carPaint(colour) } : {}), ...(kind === "picture" && paint && year ? { paint, year } : {}), sizeKey, times, firstSeenAt }));
  return { requests: requests.sort((a, b) => b.times - a.times || a.firstSeenAt.localeCompare(b.firstSeenAt)) };
});

export const decideCarRequest = onCall(options, async (request): Promise<{ id: string; sizesFixed: number }> => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(decideCarRequestSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "carList.decide");
  const db = getFirestore(), ref = db.collection(COLLECTIONS.carRequests()).doc(data.id);
  await loadAddedCars(db, user.claims.tenantId);

  const sizesFixed = await db.runTransaction(async (tx) => {
    const row = (await tx.get(ref)).data() as Stored | undefined;
    if (!row) throw new HttpsError("not-found", "This is no longer on the list. Refresh.");
    assertTenant(user, row.tenantId);
    if (row.status !== "new") throw new HttpsError("failed-precondition", "This was already decided. Refresh.");
    const now = new Date().toISOString();
    const close = (status: "added" | "ignored", added: CarAddition | null, fixed: number) => {
      tx.update(ref, { status, added, decidedAt: now, decidedBy: user.uid, sizedByCustomer: [] });
      writeAuditLog(tx, { action: `carList.${status}`, entityType: "CarRequest", entityId: ref.id, user, studioId: null, before: { kind: row.kind, make: row.make, model: row.model, ...(row.colour ? { colour: row.colour } : {}) }, after: { status, added, sizesFixed: fixed } });
      return fixed;
    };
    if (data.decision === "ignore") return close("ignored", null, 0);
    if (data.decision !== `add_${row.kind}`) throw new HttpsError("invalid-argument", "This answer does not fit. Refresh and try again.");
    if (data.decision === "add_picture") return close("added", { kind: "picture", id: row.id, make: row.make, model: row.model, year: row.year!, paint: row.paint! }, 0);
    if (data.decision === "add_colour") return close("added", { kind: "colour", make: row.make, model: row.model, colour: data.colour, paint: CAR_PAINTS.find((p) => p === data.paint) ?? "silver" }, 0);

    // The right spelling may be a car we already know: then its own name and size count.
    const known = findCarModel(data.make, data.model);
    const real = known && squashCar(known.model) === squashCar(data.model) ? known : null;
    const added: CarAddition = { kind: "car", make: real?.make ?? data.make, model: real?.model ?? data.model, sizeKey: real?.sizeKey ?? data.sizeKey, typedMake: row.make, typedModel: row.model };
    const size = STAFF_SEGMENTS.find((x) => x.key === added.sizeKey)?.value;
    // PPF is priced by size, so a size the customer guessed for this car becomes the right one. Bookings already made keep their price.
    const guessed = (row.sizedByCustomer ?? []).slice(0, 200);
    const cars = guessed.length ? await tx.getAll(...guessed.map((id) => db.collection(COLLECTIONS.vehicles()).doc(id))) : [];
    let fixed = 0;
    for (const snap of cars) {
      const car = snap.data() as Vehicle | undefined;
      if (!car || !size || car.tenantId !== row.tenantId || car.category === size || squashCar(car.make) !== squashCar(row.make) || squashCar(car.model) !== squashCar(row.model)) continue;
      tx.update(snap.ref, { category: size, updatedAt: now });
      writeAuditLog(tx, { action: "vehicle.updated", entityType: "Vehicle", entityId: snap.id, user, studioId: null, before: { category: car.category ?? null }, after: { category: size }, metadata: { reason: "car_list" } });
      fixed++;
    }
    return close("added", added, fixed);
  });
  forgetAddedCars();
  // A picture nobody will see is not kept.
  if (data.decision === "ignore") await getStorage().bucket().file(sharedPicturePath(user.claims.tenantId, data.id)).delete({ ignoreNotFound: true }).catch((error: unknown) => logger.warn("car-list: picture not removed", { id: data.id, error: String(error) }));
  return { id: data.id, sizesFixed };
});
