"use client";

import { httpsCallable } from "firebase/functions";
import type { ServicePayload } from "../experience/services-draft";
import { functions } from "./firebase";

export type ServiceSave = { serviceId: string | null; expectedUpdatedAt: string | null; payload: ServicePayload & { active?: boolean } };
/** Live at once, for customers, the Team app and the website. */
export async function saveServices(input: { items: ServiceSave[]; removeDrafts: string[] }): Promise<void> {
  await httpsCallable<typeof input, { serviceIds: string[] }>(functions, "saveServices")(input);
}

/** A change saved with the old Publish button that never went live. */
export type OldChange = { id: string; serviceId: string | null; updatedAt: string; payload: ServicePayload & { active?: boolean } };
export async function getOldChanges(): Promise<OldChange[]> {
  return (await httpsCallable<object, { drafts: OldChange[] }>(functions, "getCatalogueDrafts")({})).data.drafts;
}
