// Registers the customer's personal referral code with the server so a friend's booking can use it.
// The code itself is derived locally (referralCodeFor), so screens show it at once; this only makes it redeemable.
import { useEffect } from "react";
import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";
import { REFERRAL_LIVE } from "./referral";

const done = new Set<string>();

export function useRegisterReferralCode(uid: string | null, role: string | null): void {
  useEffect(() => {
    if (!REFERRAL_LIVE || !uid || role !== "customer" || done.has(uid)) return;
    done.add(uid);
    httpsCallable<Record<string, never>, { code: string }>(functions, "getMyReferralCode")({}).catch(() => { done.delete(uid); });
  }, [uid, role]);
}
