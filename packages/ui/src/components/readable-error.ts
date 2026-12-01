/** Fallback shown instead of raw backend text (rule evaluation errors, error codes, stack traces). */
export const TECHNICAL_ERROR_FALLBACK = "This could not load. Check your connection and try again. If it keeps happening, tell the admin.";

/** Staff should read what happened, not database internals. Plain sentences pass through unchanged. */
export function readableErrorMessage(message: string | undefined, fallback: string = TECHNICAL_ERROR_FALLBACK): string | undefined {
  if (!message) return message;
  const m = message.trim();
  const technical =
    /evaluation error|permission[-_ ]denied|PERMISSION_DENIED|FirebaseError|firestore|functions\/|auth\/|\bL\d+(:\d+)?\b|Null value error|undefined is not|TypeError|ReferenceError|\bat \S+ \(/i.test(m) ||
    // Bare Firebase error codes are lower-case; a capitalised word is a sentence someone wrote.
    /^(internal|unknown|unavailable|deadline-exceeded|failed-precondition|not-found|unauthenticated|permission-denied)$/.test(m) ||
    m.length > 160;
  return technical ? fallback : m;
}
