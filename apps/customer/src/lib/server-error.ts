/** Customer-facing copy for a failed server call.
 *
 * Server refusals are written for staff: "Current customer or car needs
 * review.", "Review the current complete estimate: expired", "Missing or
 * insufficient permissions." None of that may reach a customer screen. Each
 * known refusal is translated to a plain sentence, and anything unrecognised
 * becomes the screen's own fallback, so a thrown error never renders as-is.
 *
 * Screens keep their specific fallback so the sentence still fits the action
 * the customer just tried. */
export function customerErrorCopy(raw: string | null | undefined, fallback: string): string {
  const m = (raw ?? "").trim();
  if (!m) return fallback;
  // A refusal about the car or customer record: only the studio can fix it.
  if (/current customer or car needs review|car type changed|saved car type|profile needs a studio review|identity needs a studio review/i.test(m))
    return "The studio needs to check this record before it can go through. Call or WhatsApp us and we will fix it.";
  if (/expired/i.test(m)) return "This expired. Ask the studio to send it again.";
  // The record moved under the screen: nothing is wrong, it is just stale.
  if (/changed|reload|stale|already has|open work|already exists|review the current|history needs review/i.test(m))
    return "This changed while you were looking. Refresh and check it again.";
  // Auth and access refusals.
  if (/permission|insufficient|unauthenticated|unauthorized|not authorized|app ?check/i.test(m))
    return "We could not open this. Sign in again, or contact the studio.";
  // Transport failures.
  if (/network|offline|unavailable|timeout|timed out|failed to fetch|fetch failed/i.test(m))
    return "We could not reach the studio. Check your connection and try again.";
  return fallback;
}
