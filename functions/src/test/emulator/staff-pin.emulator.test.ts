/**
 * TEST. Staff sign-in with mobile number + 4-digit PIN (real Auth + Firestore emulators).
 * Office sets the PIN; staff sign in and get a custom token with studio claims;
 * 5 wrong PINs lock it for 15 minutes; a reset clears the lock; a deactivated
 * person cannot sign in; the PIN is never stored or audit-logged in clear.
 */
import { describe, it, expect } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import type { Employee } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { setStaffPin } from "../../functions/employee/setStaffPin.js";
import { staffPinSignIn } from "../../functions/employee/staffPinSignIn.js";
import { deactivateStaffMember } from "../../functions/employee/deactivateStaffMember.js";
import { resolveClaims } from "../../lib/roleResolver.js";

const T = "pin-tenant", S = "pin-studio";
let seq = 0;
const next = (p: string) => `${p}-${Date.now()}-${++seq}`;
const admin = (tenantId = T) => ({ uid: next("owner"), token: { role: "admin", tenantId, studioId: null } });
const db = () => getFirestore();

async function seedStaff(over: Partial<Employee> = {}): Promise<Employee> {
  const id = next("emp");
  const now = new Date().toISOString();
  const emp: Employee = { id, tenantId: T, studioId: S, authUid: "", name: "Ravi Floor", phone: "", role: "studio", active: true, createdAt: now, updatedAt: now, terminatedAt: null, ...over };
  await db().collection(COLLECTIONS.employees()).doc(id).set(emp);
  return emp;
}
// A fresh mobile per test so tests never share a number.
const mobile = () => `9${String(100000000 + ((Date.now() + ++seq * 7919) % 899999999)).padStart(9, "0")}`;
const signIn = (phone: string, pin: string) => staffPinSignIn.run({ data: { phone, pin }, rawRequest: { ip: next("ip") } } as never) as Promise<{ token: string }>;
const setPin = (employeeId: string, phone: string, pin: string, auth = admin()) => setStaffPin.run({ data: { employeeId, phone, pin }, auth } as never);

describe("staff PIN sign-in", () => {
  it("office sets a PIN; staff sign in with mobile + PIN and get studio claims on their own account", async () => {
    const emp = await seedStaff();
    const phone = mobile();
    await setPin(emp.id, `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`, "4826");
    const after = (await db().collection(COLLECTIONS.employees()).doc(emp.id).get()).data() as Employee;
    expect(after).toMatchObject({ phoneKey: phone, phone, pinSet: true });
    const secret = (await db().collection(COLLECTIONS.staffPins()).doc(emp.id).get()).data()!;
    expect(JSON.stringify(secret)).not.toContain("4826");
    expect(JSON.stringify(after)).not.toContain("scrypt");

    const { token } = await signIn(phone, "4826");
    expect(typeof token).toBe("string");
    const uid = `staff_${emp.id}`;
    expect((await getAuth().getUser(uid)).customClaims).toEqual({ role: "studio", tenantId: T, studioId: S });
    expect(((await db().collection(COLLECTIONS.employees()).doc(emp.id).get()).data() as Employee).authUid).toBe(uid);
    // The claims resolver keeps a PIN account (no email) as staff, not customer.
    expect((await resolveClaims(getAuth(), db(), { uid })).claims).toEqual({ role: "studio", tenantId: T, studioId: S });

    const logs = await db().collection(COLLECTIONS.auditLog()).where("entityId", "==", emp.id).get();
    const actions = logs.docs.map((d) => d.data()["action"]);
    expect(actions).toEqual(expect.arrayContaining(["employee.pin_set", "employee.pin_signed_in"]));
    expect(JSON.stringify(logs.docs.map((d) => d.data()))).not.toContain("4826");
  });

  it("keeps an existing (Google) account so the person's history stays theirs", async () => {
    const existing = await getAuth().createUser({ uid: next("google") });
    const emp = await seedStaff({ authUid: existing.uid });
    const phone = mobile();
    await setPin(emp.id, phone, "5931");
    await signIn(phone, "5931");
    expect((await getAuth().getUser(existing.uid)).customClaims?.["role"]).toBe("studio");
  });

  it("a wrong PIN and an unknown number get the same answer", async () => {
    const emp = await seedStaff();
    const phone = mobile();
    await setPin(emp.id, phone, "4826");
    await expect(signIn(phone, "4827")).rejects.toMatchObject({ code: "permission-denied", message: "Wrong mobile number or PIN." });
    await expect(signIn(mobile(), "4826")).rejects.toMatchObject({ code: "permission-denied", message: "Wrong mobile number or PIN." });
  });

  it("5 wrong PINs lock it (even the right PIN then fails); the office reset unlocks it", async () => {
    const emp = await seedStaff();
    const phone = mobile();
    await setPin(emp.id, phone, "4826");
    for (let i = 0; i < 4; i++) await expect(signIn(phone, "1357")).rejects.toMatchObject({ code: "permission-denied" });
    await expect(signIn(phone, "1357")).rejects.toMatchObject({ code: "resource-exhausted" });
    await expect(signIn(phone, "4826")).rejects.toMatchObject({ code: "resource-exhausted" });
    const logs = await db().collection(COLLECTIONS.auditLog()).where("entityId", "==", emp.id).where("action", "==", "employee.pin_locked").get();
    expect(logs.size).toBe(1);
    await setPin(emp.id, phone, "2468");
    await expect(signIn(phone, "2468")).resolves.toHaveProperty("token");
  });

  it("wrong PINs sent all at once are each counted: no more than 5 are ever checked", async () => {
    const emp = await seedStaff();
    const phone = mobile();
    await setPin(emp.id, phone, "4826");
    const out = await Promise.allSettled(Array.from({ length: 12 }, () => signIn(phone, "1357")));
    const checked = out.filter((r) => r.status === "rejected" && (r.reason as { code?: string }).code === "permission-denied").length;
    expect(checked).toBeLessThanOrEqual(4);
    const rec = (await db().collection(COLLECTIONS.staffPins()).doc(emp.id).get()).data()!;
    expect(rec["lockedUntil"]).not.toBeNull();
    await expect(signIn(phone, "4826")).rejects.toMatchObject({ code: "resource-exhausted" });
  });

  it("a deactivated staff member cannot sign in", async () => {
    const emp = await seedStaff();
    const phone = mobile();
    const owner = admin();
    await setPin(emp.id, phone, "4826", owner);
    await signIn(phone, "4826");
    await deactivateStaffMember.run({ data: { employeeId: emp.id }, auth: owner } as never);
    await expect(signIn(phone, "4826")).rejects.toMatchObject({ code: "permission-denied" });
  });

  it("only the office (admin of the same tenant) can set a PIN; weak PINs and shared numbers are refused", async () => {
    const emp = await seedStaff();
    const phone = mobile();
    await expect(setStaffPin.run({ data: { employeeId: emp.id, phone, pin: "4826" }, auth: { uid: "s", token: { role: "studio", tenantId: T, studioId: S } } } as never)).rejects.toMatchObject({ code: "permission-denied" });
    await expect(setPin(emp.id, phone, "4826", admin("other-tenant"))).rejects.toMatchObject({ code: "not-found" });
    await expect(setPin(emp.id, phone, "1234")).rejects.toMatchObject({ code: "invalid-argument" });
    await setPin(emp.id, phone, "4826");
    const second = await seedStaff({ name: "Asha Garage" });
    await expect(setPin(second.id, phone, "5931")).rejects.toMatchObject({ code: "already-exists" });
  });
});
