export type UserRole = "customer" | "studio" | "admin" | "superadmin" | "accountant";

/**
 * Firebase custom claims — embedded in the ID token.
 * Set only server-side with the Admin SDK (Cloud Functions, or the admin
 * app's Route Handlers). Never from client.
 */
export interface AutoDeckClaims {
  role: UserRole;
  tenantId: string;
  studioId: string | null; // only for studio-scoped staff
  // Studio staff only: true when the roster marks them a manager (price edits).
  studioManager?: boolean;
}

export type AuthorizedUser = {
  uid: string;
  displayName?: string | null;
  phone: string | null;
  email: string | null;
  claims: AutoDeckClaims;
};

export type PermissionResult =
  | { allowed: true }
  | { allowed: false; reason: string };
