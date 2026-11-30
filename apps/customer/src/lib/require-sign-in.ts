import { captureAuthReturn } from "./auth-return";

type Router = { push: (href: "/(auth)/login") => void };

/** Where the visitor is now (web), so sign-in can bring them straight back. */
export function currentPath(): string | null {
  const loc = (globalThis as { window?: { location?: { pathname: string; search: string } } }).window?.location;
  return loc ? loc.pathname + loc.search : null;
}

/**
 * Guests browse freely; this is the one way the app asks them to sign in. It
 * remembers where they were (or `returnTo`) and opens the sign-in screen.
 */
export function requireSignIn(router: Router, returnTo: string | null = currentPath()): void {
  captureAuthReturn(returnTo);
  router.push("/(auth)/login");
}
