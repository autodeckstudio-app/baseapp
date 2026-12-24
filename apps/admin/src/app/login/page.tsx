"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useAdminAuth, MFA_RECAPTCHA_CONTAINER_ID } from "../../lib/auth-context";
import { homeFor } from "../../lib/staff-access";
import { ShutterSignIn, SignInAlert, SignInButton } from "@autodeck/ui/web";
import { markOpening, startOpening } from "../../experience/ShutterLayer";

// Google-only sign-in. The studio owner's account opens the full app; Gmail
// addresses on the staff roster open the Studio floor; anyone else is told
// to ask the owner to add them. The scene is the studio shutter: it rolls up
// over the first page once Google and the server both say yes.
export default function LoginPage() {
  const { user, claims, loading, signIn, confirmMfaCode, mfaRequired, error } = useAdminAuth();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (loading || !user || !claims) return;
    startOpening();
    router.replace(homeFor(claims.role));
  }, [loading, user, claims, router]);

  async function handleGoogle() {
    setSubmitting(true);
    setLocalError(null);
    markOpening();
    try {
      const outcome = await signIn();
      // Signed in: stay busy until the redirect replaces this page, so the
      // sign-in screen does not flash back. A safety release stops a stuck
      // navigation from leaving the button disabled for good.
      if (outcome === "signed-in") window.setTimeout(() => setSubmitting(false), 10000);
      else setSubmitting(false);
      // "signed-in" is handled by the effect above; "mfa" shows the code
      // form; "redirect" leaves the page.
    } catch {
      // auth-context sets the precise message (or none for a closed popup)
      setSubmitting(false);
    }
  }

  async function handleConfirmCode(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setLocalError(null);
    try {
      await confirmMfaCode(code);
    } catch {
      setLocalError("Verification failed. Check the code and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const message = localError ?? error;

  return (
    <ShutterSignIn>
      {message ? <SignInAlert>{message}</SignInAlert> : null}
      {mfaRequired ? (
        <form onSubmit={handleConfirmCode} style={{ display: "grid", gap: 12 }}>
          <label htmlFor="code">Verification code</label>
          <input id="code" type="text" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} />
          <button type="submit" className="si-go" disabled={submitting}>{submitting ? "Checking" : "Continue"}</button>
        </form>
      ) : (
        <>
          <SignInButton label="Continue with Google" busyLabel={user && claims ? "Opening the office" : loading ? "One moment" : "Opening Google"} busy={submitting || loading} onGo={() => void handleGoogle()} />
          <p>Owner&apos;s account only</p>
        </>
      )}
      {/* Invisible reCAPTCHA host for an MFA phone challenge on accounts
          that enrolled one. Never visibly rendered. */}
      <div id={MFA_RECAPTCHA_CONTAINER_ID} />
    </ShutterSignIn>
  );
}
