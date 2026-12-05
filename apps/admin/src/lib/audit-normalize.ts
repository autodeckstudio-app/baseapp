import type { AuditLog } from "@autodeck/core";

/** Older or system-written entries can lack fields. Fill them so the page never crashes on one bad row. */
export function normalizeAuditEntry(docId: string, raw: Record<string, unknown>): AuditLog {
  const text = (v: unknown, fallback: string) => (typeof v === "string" && v ? v : fallback);
  return {
    ...(raw as unknown as AuditLog),
    id: text(raw["id"], docId),
    action: text(raw["action"], "unknown") as AuditLog["action"],
    entityType: text(raw["entityType"], "Record"),
    entityId: text(raw["entityId"], docId),
    performedBy: text(raw["performedBy"], "system"),
    performedByRole: text(raw["performedByRole"], "system"),
    createdAt: text(raw["createdAt"], "1970-01-01T00:00:00.000Z"),
  };
}
