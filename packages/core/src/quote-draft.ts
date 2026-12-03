// Garage quotation drafted by staff on an inspection job (owner flow, 2 Dec 2026):
// staff fill the lines, the office approves (which sends it to the customer), the customer
// approves, and the job continues as normal work. Amounts are paise integers before tax;
// the server adds tax with the shared pricing engine. A draft is staff-only until the
// office approves it: only then do its lines reach the booking the customer reads.

export type QuoteLineKind = "part" | "labour";

export interface QuoteDraftLine {
  kind: QuoteLineKind;
  label: string;
  /** Paise, before tax. */
  amountPaise: number;
}

export type QuoteDraftState = "with_office" | "returned" | "sent";

export interface QuoteDraft {
  /** Same as the booking id: one draft per price-on-request booking. */
  id: string;
  tenantId: string;
  studioId: string;
  bookingId: string;
  jobId: string;
  customerId: string;
  /** Starts at 1, +1 on every staff submit. The office approves an exact revision. */
  revision: number;
  state: QuoteDraftState;
  lines: QuoteDraftLine[];
  /** What the inspection found. Customer-visible once the office sends the quote. */
  findings: string;
  submittedBy: string;
  submittedAt: string;
  /** Office note when the draft is sent back to staff. Staff-only. */
  returnNote: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
  updatedAt: string;
}

/** What the customer sees on the booking once the office sends the quote. */
export interface SentQuote {
  revision: number;
  lines: QuoteDraftLine[];
  findings: string;
  sentAt: string;
}

export const QUOTE_LINE_LIMIT = 30;
export const QUOTE_LABEL_MAX = 120;
export const QUOTE_FINDINGS_MAX = 2000;
/** ₹10,00,000 per line: a typo guard, not a business limit. */
export const QUOTE_LINE_MAX_PAISE = 100_000_000;

export const QUOTE_LINE_KIND_LABEL: Record<QuoteLineKind, string> = { part: "Part", labour: "Labour" };

export const QUOTE_DRAFT_STATE_LABEL: Record<QuoteDraftState, string> = {
  with_office: "With the office",
  returned: "Sent back to staff",
  sent: "Sent to customer",
};

/** Sum of the lines in paise, before tax. */
export function quoteDraftSubtotal(lines: readonly QuoteDraftLine[]): number {
  return lines.reduce((sum, l) => sum + l.amountPaise, 0);
}

/** Null when the lines and findings can be submitted, otherwise a plain sentence for staff. */
export function quoteDraftProblem(lines: readonly QuoteDraftLine[], findings: string): string | null {
  if (lines.length === 0) return "Add at least one part or labour line.";
  if (lines.length > QUOTE_LINE_LIMIT) return `A quote can have up to ${QUOTE_LINE_LIMIT} lines.`;
  for (const l of lines) {
    if (l.kind !== "part" && l.kind !== "labour") return "Each line is a part or labour.";
    const label = l.label.trim();
    if (!label) return "Every line needs a description.";
    if (label.length > QUOTE_LABEL_MAX) return `Keep each description under ${QUOTE_LABEL_MAX} characters.`;
    if (!Number.isSafeInteger(l.amountPaise) || l.amountPaise <= 0) return `Enter an amount for "${label}".`;
    if (l.amountPaise > QUOTE_LINE_MAX_PAISE) return `Check the amount for "${label}".`;
  }
  if (!findings.trim()) return "Write what the inspection found.";
  if (findings.length > QUOTE_FINDINGS_MAX) return `Keep the findings under ${QUOTE_FINDINGS_MAX} characters.`;
  return null;
}

/** Rupees typed by staff ("1,250.50") to paise, or null when it is not a positive amount. */
export function rupeesToPaise(text: string): number | null {
  const clean = text.replace(/[,\s₹]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const [whole, frac = ""] = clean.split(".");
  const paise = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return Number.isSafeInteger(paise) && paise > 0 ? paise : null;
}

/** serviceId on an extra-work approval made of typed garage lines rather than a catalogue service. */
export const GARAGE_EXTRA_SERVICE_ID = "garage-extra";
