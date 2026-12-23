// "Report a problem" is a message to the office with what it is about already written, so nobody has to explain which visit.
export const PROBLEM_KINDS = ["Work is not right", "Bill looks wrong", "Something is missing", "Something else"] as const;
export type ProblemKind = (typeof PROBLEM_KINDS)[number];
const LIMIT = 500; // the server's limit for one message

export const problemHref = (about: string) => ({ pathname: "/(tabs)/messages" as const, params: { about: about.slice(0, 120) } });
export const problemRoom = (about: string, kind: ProblemKind) => LIMIT - problemText(about, kind, "").length;
export function problemText(about: string, kind: ProblemKind, text: string): string {
  return `Problem: ${kind}. About: ${about.trim().slice(0, 120)}. ${text.trim()}`.trimEnd();
}
