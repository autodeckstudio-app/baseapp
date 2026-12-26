// "Report a problem" is a message to the office with what it is about already written, so nobody has to explain which visit.
export const PROBLEM_KINDS = ["Work is not right", "Bill looks wrong", "Something is missing", "Something else"] as const;
export type ProblemKind = (typeof PROBLEM_KINDS)[number];
const LIMIT = 500; // the server's limit for one message

/** Marks, bubbles or edges after the work: tell us within 7 days. The last day in words, or null once it has passed. */
export function tellUsBy(goneHomeAt: string | null | undefined, nowMs: number): string | null {
  const last = Date.parse(goneHomeAt ?? "") + 7 * 86_400_000;
  return last > nowMs ? new Date(last).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" }) : null;
}

export const problemHref = (about: string) => ({ pathname: "/(tabs)/messages" as const, params: { about: about.slice(0, 120) } });
export const problemRoom = (about: string, kind: ProblemKind) => LIMIT - problemText(about, kind, "").length;
export function problemText(about: string, kind: ProblemKind, text: string): string {
  return `Problem: ${kind}. About: ${about.trim().slice(0, 120)}. ${text.trim()}`.trimEnd();
}
