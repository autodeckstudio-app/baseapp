// Studio login helpers: read the mobile number and turn a sign-in error into plain words.

/** The 10-digit mobile without +91, 0, spaces or dashes; null if it is not an Indian mobile. */
export function readMobile(v: string): string | null {
  const s = v.replace(/[\s-]/g, "").replace(/^(\+91|0091|91(?=\d{10}$)|0(?=\d{10}$))/, "");
  return /^[6-9]\d{9}$/.test(s) ? s : null;
}

/** The server's own words for a wrong or locked PIN; a plain network message otherwise. */
export function pinSignInProblem(e: { code?: string; message?: string } | null | undefined): string {
  const code = e?.code ?? "";
  if (/permission-denied|resource-exhausted|invalid-argument/.test(code) && e?.message) return e.message;
  return "Could not reach AutoDeck. Check your internet and try again.";
}
