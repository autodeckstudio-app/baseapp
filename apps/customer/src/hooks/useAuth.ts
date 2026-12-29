import { createContext, createElement, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { User } from "firebase/auth";
import type { AutoDeckClaims } from "@autodeck/auth";
import { onIdTokenChanged, resolveExistingCustomerDocId, resolveMyCustomerDocResolution, type CustomerDocResolution } from "../lib/auth-service";
import { forgetSavedCopy } from "../lib/saved-copy";
import { priceCache } from "../lib/price-cache";

type AuthState =
  | { status: "loading" }
  | { status: "unauthenticated" }
  | { status: "authenticated_no_claims"; user: User }
  | {
      status: "ready";
      user: User;
      claims: AutoDeckClaims;
      customerDocId: string | null;
      // Truthful resolution outcome: routes must distinguish "absent"
      // (verifiably no record / claim pending) from "error" (unknown - a
      // transient failure, never render as genuinely empty).
      customerDocResolution: CustomerDocResolution["outcome"];
    };

/**
 * Reads and watches Firebase Auth state + custom claims.
 *
 * Status flow:
 *   loading → unauthenticated (no user)
 *   loading → authenticated_no_claims (signed in, profile not set up yet)
 *   loading → ready (signed in + claims set)
 *
 * After Google sign-in, the app calls setupCustomerProfile + refreshAuthToken,
 * which fires onIdTokenChanged again with updated claims.
 */
const SharedAuth = createContext<AuthState | null>(null);

/** One live subscription per app root. No persisted ownership result or timeout bypass. */
export function CustomerAuthProvider({ children }: { children: ReactNode }) {
  const state = useAuthSubscription(true);
  return createElement(SharedAuth.Provider, { value: state }, children);
}

export function useAuth(): AuthState {
  const shared = useContext(SharedAuth);
  // Standalone fixtures/embedders retain the original hook. Root consumers read
  // the same live state without creating duplicate Firebase listeners/probes.
  const standalone = useAuthSubscription(shared === null);
  return shared ?? standalone;
}

function useAuthSubscription(enabled: boolean): AuthState {
  const [state, setShown] = useState<AuthState>({ status: "loading" });
  const shown = useRef(state);

  useEffect(() => {
    const setState = (next: AuthState) => { shown.current = next; setShown(next); };
    if (!enabled) return undefined;
    // Stale-async guard: a newer auth event (sign-out, account switch, token
    // refresh) supersedes any resolution still in flight.
    let generation = 0;
    const unsubscribe = onIdTokenChanged(async (user) => {
      const gen = ++generation;
      // The hourly pass renewal of the same person keeps the screen as it is: "loading" takes every page away, and a
      // half-filled booking with it. Anyone else, or a sign-out, drops the old identity before any lookup.
      const before = shown.current;
      const same = user && before.status === "ready" && before.user.uid === user.uid ? before : null;
      if (!same) {
        priceCache.setScope(null, null);
        setState({ status: "loading" });
      }
      if (!user) {
        void forgetSavedCopy();
        priceCache.setScope(null, null);
        setState({ status: "unauthenticated" });
        return;
      }

      // Read custom claims from the ID token result. A transient failure here
      // must still reach a TERMINAL state (never an infinite loading screen);
      // the next token event retries.
      let tokenResult;
      try {
        tokenResult = await user.getIdTokenResult();
      } catch {
        // Already in, and only this look failed: stay in. The server still checks every action.
        if (gen !== generation || same) return;
        priceCache.setScope(null, null);
        setState({ status: "unauthenticated" });
        return;
      }
      if (gen !== generation) return; // superseded while reading claims
      const rawClaims = tokenResult.claims as Record<string, unknown>;

      if (
        typeof rawClaims["role"] === "string" &&
        typeof rawClaims["tenantId"] === "string"
      ) {
        const claims: AutoDeckClaims = {
          role: rawClaims["role"] as AutoDeckClaims["role"],
          tenantId: rawClaims["tenantId"] as string,
          studioId:
            typeof rawClaims["studioId"] === "string"
              ? rawClaims["studioId"]
              : null,
        };
        priceCache.setScope(user.uid, claims.tenantId);
        // Canonical customer record id (staff-first): a claimed walk-in
        // record keeps its staged doc id. Lists must key on this, never uid.
        // Customers resolve through the app's self-serve path (which can
        // create/claim); staff resolve READ-ONLY (an existing verified
        // record only, never a creation). Null is never a reason to create.
        // Resolvers never throw, but keep the terminal guarantee explicit:
        // ready always fires.
        let customerDocId: string | null = null;
        let customerDocResolution: CustomerDocResolution["outcome"] = "error";
        try {
          const r =
            claims.role === "customer"
              ? await resolveMyCustomerDocResolution()
              : await resolveExistingCustomerDocId();
          customerDocResolution = r.outcome;
          customerDocId = r.outcome === "resolved" ? r.customerDocId : null;
        } catch {
          customerDocId = null;
          customerDocResolution = "error";
        }
        if (gen !== generation) return; // superseded while resolving
        if (same && same.claims.role === claims.role && same.claims.tenantId === claims.tenantId && same.claims.studioId === claims.studioId
          && (customerDocResolution === "error" || (same.customerDocId === customerDocId && same.customerDocResolution === customerDocResolution))) return;
        setState({ status: "ready", user, claims, customerDocId, customerDocResolution });
      } else {
        // User is signed in but claims not set yet (first sign-in)
        priceCache.setScope(user.uid, null);
        setState({ status: "authenticated_no_claims", user });
      }
    });

    // Unmount invalidates the generation: a resolution still in flight must
    // never setState on an unmounted hook.
    return () => {
      generation += 1;
      unsubscribe();
    };
  }, [enabled]);

  return state;
}
