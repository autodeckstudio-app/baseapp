import { PAY_AT_STUDIO_GROUPS } from "./pay-online.js";
import { menuGroupOf } from "./menu.js";
import type { ServiceCategory } from "./types/service.js";

/** Protection, garage and modifications. Everything else is washing and detailing. */
export function isBiggerService(category: ServiceCategory | string | null | undefined): boolean {
  if (!category) return false;
  return (PAY_AT_STUDIO_GROUPS as readonly string[]).includes(menuGroupOf(category as ServiceCategory).key);
}

/** Bigger if any service on the visit is bigger. */
export const isBiggerVisit = (categories: ReadonlyArray<ServiceCategory | string | null | undefined>): boolean => categories.some((c) => isBiggerService(c));
