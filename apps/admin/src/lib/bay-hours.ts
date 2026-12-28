// The studio's settled bays and hours, for the services that still say something else.
import { bayAndHours, type Service } from "@autodeck/core";
import { preserveUneditedServiceFields } from "../experience/service-edit-preservation";
import { draftFromService, toServicePayload } from "../experience/services-draft";
import type { ServiceSave } from "./service-save";

export function bayHoursChanges(services: Service[]): ServiceSave[] {
  return services.flatMap((s): ServiceSave[] => {
    const next = s.active ? bayAndHours(s) : null;
    const made = next ? toServicePayload(draftFromService(s)) : null;
    return next && made?.ok ? [{ serviceId: s.id, expectedUpdatedAt: s.updatedAt, payload: { ...preserveUneditedServiceFields(made.payload, s), ...next } }] : [];
  });
}
