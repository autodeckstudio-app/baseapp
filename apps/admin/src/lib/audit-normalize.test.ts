import { describe, expect, it } from "vitest";
import { normalizeAuditEntry } from "./audit-normalize";

describe("normalizeAuditEntry", () => {
  it("fills missing fields so the audit page can render every row", () => {
    const e = normalizeAuditEntry("doc1234567", { tenantId: "t", before: null });
    expect(e.performedBy).toBe("system");
    expect(e.action).toBe("unknown");
    expect(e.entityId).toBe("doc1234567");
    expect(e.entityType).toBe("Record");
    expect(e.createdAt.slice(0, 4)).toBe("1970");
  });
  it("keeps real values", () => {
    const e = normalizeAuditEntry("d", { performedBy: "u1", action: "job.price_overridden", entityType: "ServiceJob", entityId: "j1", performedByRole: "admin", createdAt: "2026-12-05T10:00:00.000Z" });
    expect(e.performedBy).toBe("u1");
    expect(e.action).toBe("job.price_overridden");
  });
});
