import { onCall } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { AttendanceRecord, Employee, LeaveAsk, StaffAsk } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { getStaffPaySchema } from "../../schemas/employee.js";
import { carsByPerson, staffMonth } from "../../lib/salary.js";
import { studioDate } from "../../lib/staff-days.js";

/** Admin only: days, pay and advances of everyone who worked in a month, those who left included, and what the team is waiting for an answer on. */
export const getStaffPay = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const { month } = validate(getStaffPaySchema, request.data);
  await enforceRateLimit(subjectFrom(user), "staff.pay");
  const db = getFirestore();
  const col = (name: string) => db.collection(name).where("tenantId", "==", user.claims.tenantId);
  const [team, cars, extra, leave] = await Promise.all([col(COLLECTIONS.employees()).get(), carsByPerson(db, user.claims.tenantId, month), col(COLLECTIONS.attendance()).where("overtime.status", "==", "asked").get(), col(COLLECTIONS.staffLeave()).where("status", "==", "asked").get()]);
  const all = team.docs.map((d) => d.data() as Employee), nameOf = new Map(all.map((e) => [e.id, e.name]));
  const asks: StaffAsk[] = [
    ...leave.docs.map((d) => d.data() as LeaveAsk).sort((a, b) => a.from.localeCompare(b.from)).map((l): StaffAsk => ({ kind: "leave", id: l.id, employeeId: l.employeeId, name: nameOf.get(l.employeeId) ?? l.name, from: l.from, to: l.to, note: l.note })),
    ...extra.docs.map((d) => d.data() as AttendanceRecord).sort((a, b) => a.date.localeCompare(b.date)).map((r): StaffAsk => ({ kind: "overtime", employeeId: r.employeeId, name: nameOf.get(r.employeeId) ?? "", date: r.date, minutes: r.overtime!.minutes, note: r.overtime!.note })),
  ];
  const people = all.filter((e) => !e.erasedAt && e.role === "studio" && e.studioId && (e.active || (e.terminatedAt && studioDate(new Date(e.terminatedAt)).slice(0, 7) >= month)) && studioDate(new Date(e.createdAt)).slice(0, 7) <= month);
  return { month, today: studioDate(), asks, people: (await Promise.all(people.map((e) => staffMonth(db, e, month, cars.get(e.id) ?? 0)))).sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name)) };
});
