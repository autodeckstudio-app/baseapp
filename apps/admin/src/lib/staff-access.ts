// Admin host navigation. Studio credentials are valid only on the separate floor app.
import type { UserRole } from "@autodeck/auth";

export const OFFICE_HOME = "/dashboard";

export function canSeeOffice(role: UserRole | undefined | null): boolean {
  return role === "admin";
}

export function canVisit(role: UserRole | undefined | null, pathname: string): boolean {
  if (canSeeOffice(role)) return true;
  return false;
}

export function homeFor(role: UserRole | undefined | null): string {
  return canSeeOffice(role) ? OFFICE_HOME : "/login";
}
