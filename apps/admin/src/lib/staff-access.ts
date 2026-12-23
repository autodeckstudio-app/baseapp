// Admin host navigation. Studio credentials are valid only on the separate floor app.
import type { UserRole } from "@autodeck/auth";

export const STUDIO_HOME = "/jobs";
export const OFFICE_HOME = "/dashboard";

export const STUDIO_PATHS = ["/jobs", "/bookings", "/attendance"] as const;

export function isStudioPath(pathname: string): boolean {
  return STUDIO_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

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
