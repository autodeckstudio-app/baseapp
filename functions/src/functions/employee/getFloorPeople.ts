import { onCall } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { leftAt, workWord, type AttendanceRecord, type Employee } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { getFloorPeopleSchema } from "../../schemas/employee.js";
import { attendanceId, studioDate } from "../../lib/staff-days.js";

/** Who a car can be given to: name, what they do and whether they are here now. No mobile, PIN or pay leaves the server. */
export const getFloorPeople = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin");
  validate(getFloorPeopleSchema, request.data ?? {});
  await enforceRateLimit(subjectFrom(user), "staff.people");
  const db = getFirestore();
  const people = (await db.collection(COLLECTIONS.employees()).where("tenantId", "==", user.claims.tenantId).where("active", "==", true).get()).docs
    .map((d) => d.data() as Employee).filter((e) => e.role === "studio" && (user.claims.role === "admin" || e.studioId === user.claims.studioId));
  if (!people.length) return { people: [] };
  const today = studioDate();
  const days = await db.getAll(...people.map((e) => db.collection(COLLECTIONS.attendance()).doc(attendanceId(e, today))));
  return {
    people: people.map((e, i) => {
      const day = days[i]?.data() as AttendanceRecord | undefined;
      return { id: e.id, name: e.name, team: e.team ?? "both", does: workWord(e), me: e.authUid === user.uid, here: !!day?.checkInAt && !leftAt(day, Date.now()) };
    }).sort((a, b) => Number(b.me) - Number(a.me) || Number(b.here) - Number(a.here) || a.name.localeCompare(b.name)),
  };
});
