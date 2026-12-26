// Pure helpers for the car Documents section. No Firebase here so they can be tested directly.

export type DocLike = { id: string; kind: string; reference: string; title?: string | null; expiresOn: string | null; supersededAt?: string | null; submissionId?: string | null };

const KIND_LABELS: Record<string, string> = { RC: "Registration Certificate", INSURANCE: "Insurance", PUC: "PUC Certificate", FASTAG: "FastTag", OTHER: "Other" };

/** Row title: an OTHER document shows the name the customer gave it. Older ones without a name still render as "Other". */
export function paperName(p: Pick<DocLike, "kind" | "title">): string {
  if (p.kind === "OTHER" && p.title && p.title.trim()) return p.title.trim();
  return KIND_LABELS[p.kind] ?? p.kind;
}

/** Same rule as the server: case-insensitive, spaces ignored. */
export function numberKey(reference: string): string { return reference.replace(/\s+/g, "").toUpperCase(); }

export function numberClash(all: DocLike[], reference: string, exceptId?: string | null, exceptSubmissionId?: string | null): string | null {
  const key = numberKey(reference);
  if (!key) return null;
  return all.some((p) => p.id !== exceptId && !(exceptSubmissionId && p.submissionId === exceptSubmissionId) && !p.supersededAt && numberKey(p.reference ?? "") === key) ? "This number is already saved on one of your documents." : null;
}

/** Customer-facing text for a failed document save. Known cases keep their exact meaning; a raw
 * browser/network TypeError ("Failed to fetch", "Load failed", "Network request failed") never
 * reaches the customer untranslated. A network exception means the OUTCOME is unknown - the
 * response can be lost after the server committed the write - so the copy says to check the
 * documents list first and retry only if the record is not there. A same-session retry resends
 * the same submission id, which the server replays without duplicating (op-lock tested).
 * Unknown genuine failures still show their real message. */
export function docSaveErrorMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : "";
  if (/already saved/i.test(msg)) return "This number is already saved on one of your documents.";
  if (/failed to fetch|load failed|network request failed|networkerror/i.test(msg)) return "Couldn't confirm the save. Check your documents, then retry if it isn't there.";
  return msg || "Could not save the document.";
}

export function daysLeftLabel(days: number): string {
  return days < 0 ? "Expired" : days === 0 ? "Expires today" : `${days} day${days === 1 ? "" : "s"} left`;
}

