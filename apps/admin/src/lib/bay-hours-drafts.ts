// The studio's bays and hours as ordinary menu drafts. Nothing here is live: the owner reviews and publishes them
// like any other change to the menu.
import { bayAndHours, type Service } from "@autodeck/core";
import { preserveUneditedServiceFields } from "../experience/service-edit-preservation";
import { draftFromService, toServicePayload } from "../experience/services-draft";
import type { PreparedDraft } from "./prepared-catalogue";

export function bayHoursDrafts(services: Service[]): { drafts: PreparedDraft[] } {
  return { drafts: services.flatMap((s): PreparedDraft[] => {
    const next = s.active ? bayAndHours(s) : null;
    if (!next) return [];
    const made = toServicePayload(draftFromService(s));
    if (!made.ok) return [];
    // One id per service and version, so pressing the button again picks up the same drafts.
    const draftId = `bay_hours_${s.id}_${s.updatedAt}`.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 128);
    return [{ draftId, serviceId: s.id, expectedServiceUpdatedAt: s.updatedAt, expectedDraftVersion: 0, payload: { ...preserveUneditedServiceFields(made.payload, s), ...next } }];
  }) };
}
