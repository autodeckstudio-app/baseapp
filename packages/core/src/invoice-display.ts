// Display helpers for invoice line items. Older invoices may carry a raw
// "Service <catalogue id>" label from before names were snapshotted; never show an id.

const RAW_ID = /\bsvc-[a-z0-9][a-z0-9-]*/i;

function humanizeId(raw: string): string {
  const words = raw.replace(/^svc-/i, "").replace(/^brand-/i, "").split("-").filter(Boolean);
  if (words.length === 0) return "Service";
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

/**
 * Customer-facing name for one line. Order: stored snapshot name, catalogue by
 * stored serviceId, catalogue by an id embedded in the description, readable
 * description as written, last resort a humanized id. Never returns a raw id.
 */
export function invoiceServiceLabel(li: {description?: string | null; serviceId?: string | null; serviceName?: string | null}, catalogue: Record<string, string>): string {
  const snap = li.serviceName?.trim();
  if (snap) return snap;
  if (li.serviceId && catalogue[li.serviceId]) return catalogue[li.serviceId] ?? "";
  const desc = (li.description ?? "").trim();
  const m = RAW_ID.exec(desc);
  if (m) {
    const hit = catalogue[m[0]] ?? catalogue[m[0].toLowerCase()];
    if (hit) return hit;
    const rest = desc.replace(RAW_ID, "").replace(/^\s*(service)?\s*[:\-]?\s*/i, "").trim();
    return rest.length > 0 && !/^service$/i.test(rest) ? rest : humanizeId(m[0]);
  }
  return desc || "Service";
}

/** The bill for buying a Club plan. A wash the plan covers names the membership too, but it is settled by the plan, not paid. */
export function isClubSale(inv: { membershipId?: string | null | undefined; settlementKind?: string | null | undefined }): boolean {
  return !!inv.membershipId && inv.settlementKind !== "membership_covered";
}
