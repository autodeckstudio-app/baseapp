import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { onIdTokenChanged, type User } from "firebase/auth";
import type { AutoDeckClaims } from "@autodeck/auth";
import { httpsCallable } from "firebase/functions";
import { collection, getDocs, limit, query, where } from "firebase/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { auth, db, functions } from "../lib/firebase";
import { onReturn } from "../lib/on-return";
import { pickDefaultStudio } from "../lib/default-studio";

type AuthState =
  | { status: "loading" }
  | { status: "unauthenticated" }
  | { status: "unauthorized"; user: User } // signed in but not studio/admin
  | { status: "ready"; user: User; claims: AutoDeckClaims };

const KEPT = "autodeck.studio-session";
/** Who last worked on this phone, so the app opens without internet. Removed at sign-out. Names no secret. */
async function keepClaims(uid: string | null, claims: AutoDeckClaims | null): Promise<void> {
  try {
    if (uid && claims) await AsyncStorage.setItem(KEPT, JSON.stringify({ uid, claims }));
    else await AsyncStorage.removeItem(KEPT);
  } catch { /* storage full or blocked: the app then needs internet to open */ }
}
async function keptClaims(uid: string): Promise<AutoDeckClaims | null> {
  try {
    const x = JSON.parse((await AsyncStorage.getItem(KEPT)) ?? "null") as { uid?: string; claims?: AutoDeckClaims } | null;
    return x?.uid === uid && x.claims && STUDIO_APP_ROLES.has(x.claims.role) ? x.claims : null;
  } catch { return null; }
}

const sameScope = (a: AutoDeckClaims, b: AutoDeckClaims) => a.role === b.role && a.tenantId === b.tenantId && a.studioId === b.studioId;

const STUDIO_APP_ROLES = new Set(["studio", "admin"]);

/**
 * Reads and watches Firebase Auth state + custom claims for the studio app.
 * Staff sign in with mobile number + PIN (staffPinSignIn sets their claims
 * before returning the sign-in token). Older Google accounts with no claims
 * yet are resolved once through setupCustomerProfile.
 */
export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>({ status: "loading" });

  // Someone who left the team is signed out when they come back to the app, not up to an hour later.
  useEffect(() => onReturn(() => { auth.currentUser?.getIdToken(true).catch(() => undefined); }), []);

  useEffect(() => {
    let generation=0;
    const unsubscribe = onIdTokenChanged(auth, async (user) => {
      const current=++generation;
      // The hourly pass renewal of the same person keeps the screen as it is. Going back to "loading"
      // restarted every live list at once, which blanked the floor and could crash Firestore
      // ("INTERNAL ASSERTION FAILED: Unexpected state"). A new person or a sign-out still starts clean.
      setState((prev)=>user&&prev.status==="ready"&&prev.user.uid===user.uid?prev:{status:"loading"});
      if (!user) {
        void keepClaims(null, null);
        if(current!==generation)return;
        setState({ status: "unauthenticated" });
        return;
      }

      let tokenResult;
      try{tokenResult=await user.getIdTokenResult();}catch(err){
        // No internet and the hourly pass ran out: open as last time. The server still checks every action.
        const kept=(err as{code?:string}|null)?.code==="auth/network-request-failed"?await keptClaims(user.uid):null;
        if(current===generation)setState(kept?{status:"ready",user,claims:kept}:{status:"unauthenticated"});return;}
      if(current!==generation)return;
      if (typeof (tokenResult.claims as Record<string, unknown>)["role"] !== "string") {
        // First Google sign-in: the server resolves the role from the staff
        // roster and sets claims; then refresh the token to receive them.
        try {
          if(current!==generation)return;
          await httpsCallable(functions, "setupCustomerProfile")({});
          if(current!==generation)return;
          tokenResult = await user.getIdTokenResult(true);
        } catch {
          // Falls through to "unauthorized" below.
        }
      }
      if(current!==generation)return;
      const rawClaims = tokenResult.claims as Record<string, unknown>;
      const role = typeof rawClaims["role"] === "string" ? rawClaims["role"] : null;
      const tenantId = typeof rawClaims["tenantId"] === "string" ? rawClaims["tenantId"] : null;

      if (role && STUDIO_APP_ROLES.has(role) && tenantId) {
        const claimStudio = typeof rawClaims["studioId"] === "string" ? rawClaims["studioId"] : null;
        let studioId = claimStudio;
        if (!studioId && role !== "studio") {
          try {
            const snap = await getDocs(query(collection(db, COLLECTIONS.studioConfig()), where("tenantId", "==", tenantId), limit(20)));
            studioId = pickDefaultStudio(null, role, snap.docs.map((d) => ({ id: d.id })));
          } catch {
            studioId = null;
          }
        }
        if(current!==generation)return;
        const claims: AutoDeckClaims = { role: role as AutoDeckClaims["role"], tenantId, studioId };
        if (studioId) void keepClaims(user.uid, claims);
        setState((prev) => (prev.status === "ready" && prev.user === user && sameScope(prev.claims, claims) ? prev : { status: "ready", user, claims }));
      } else {
        // Signed in but not a studio-app role (e.g. a customer account, or a
        // deactivated staff member whose claims haven't been revoked yet).
        setState({ status: "unauthorized", user });
      }
    });

    return ()=>{generation++;unsubscribe()};
  }, []);

  return state;
}
