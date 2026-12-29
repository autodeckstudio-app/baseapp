"use client";

import { collection, getDocs, query, where } from "firebase/firestore";
import type { Employee, ExpensePaidVia, StaffAsk, StaffMonth, StaffPayTerms, StaffWork } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "./firebase";

export async function listStaff(tenantId: string): Promise<Employee[]> {
  const q = query(collection(db, COLLECTIONS.employees()), where("tenantId", "==", tenantId));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as Employee);
}

interface AddStaffMemberInput {
  name: string;
  // The 10-digit mobile number they sign in with.
  phone: string;
  role: "studio";
  studioId: string | null;
}

// Roster changes go through the admin app's own server route (Admin SDK,
// session-cookie gated) so they work before Cloud Functions are deployed.
// The matching callables stay in functions/ for the mobile apps.
async function callStaffRoute<T>(method: "POST" | "PATCH", body: unknown, url = "/api/staff"): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    credentials: "same-origin",
  });
  const data = (await res.json().catch(() => ({}))) as { message?: string } & T;
  if (!res.ok) throw new Error(data.message ?? "Request failed.");
  return data;
}

export async function addStaffMember(input: AddStaffMemberInput): Promise<{ employeeId: string }> {
  return callStaffRoute("POST", input);
}

// Sets or resets a staff member's sign-in mobile and PIN. Cloud Function only:
// the PIN is hashed there and never stored or returned anywhere else.
export async function setStaffPin(employeeId: string, phone: string, pin: string): Promise<void> {
  await httpsCallable(functions, "setStaffPin")({ employeeId, phone, pin });
}

export async function updateStaffRole(
  employeeId: string,
  role: "studio",
  studioId: string | null,
): Promise<void> {
  await callStaffRoute("PATCH", { employeeId, role, studioId });
}

const call = <T = unknown>(name: string, data: object): Promise<T> => httpsCallable<object, T>(functions, name)(data).then((r) => r.data);

// Leaving ends an open day, gives their cars back and stops the PIN, so it runs on the server in one place.
export const deactivateStaffMember = (employeeId: string) => call("deactivateStaffMember", { employeeId });
/** Someone who already left: their mobile, sign-in, days and documents go, and it cannot be undone. */
export const eraseStaffMember = (employeeId: string) => call("deactivateStaffMember", { employeeId, forGood: true });
export const restoreStaffMember = (employeeId: string) => call("restoreStaffMember", { employeeId });
export const renameStaffMember = (employeeId: string, name: string) => call("updateStaffDetails", { employeeId, name });
/** What someone does; it also decides which cars they see first. */
export const setStaffWork = (employeeId: string, work: StaffWork | null) => call("updateStaffDetails", { employeeId, work });
export const decideLeave = (id: string, answer: "paid" | "unpaid" | "declined") => call("decideLeave", { id, answer });
export const decideOvertime = (i: { employeeId: string; date: string; yes: boolean; minutes: number }) => call("decideOvertime", i);
export const setStaffPay = (employeeId: string, pay: StaffPayTerms) => call("updateStaffDetails", { employeeId, pay });

/** Everyone's days, pay and advances in a month (YYYY-MM), and what the team is waiting for an answer on. */
export const getStaffPay = (month: string) => call<{ month: string; today: string; people: StaffMonth[]; asks: StaffAsk[] }>("getStaffPay", { month });
export const paySalary = (i: { employeeId: string; month: string; extraPaise: number; extraNote?: string; paidVia: ExpensePaidVia; paidOn: string; duePaise: number }) => call("paySalary", i);
export const undoSalary = (employeeId: string, month: string) => call("undoSalary", { employeeId, month });

export interface FloorPerson { id: string; name: string; does: string; me: boolean; here: boolean }
export const getFloorPeople = () => call<{ people: FloorPerson[] }>("getFloorPeople", {}).then((r) => r.people);
/** `expected` is who the screen showed, so two people never overwrite each other. */
export const assignJob = (jobId: string, employeeId: string | null, expected: string | null) => call("assignJob", { jobId, employeeId, expected });
