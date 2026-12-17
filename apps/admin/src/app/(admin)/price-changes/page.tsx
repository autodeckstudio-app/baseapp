"use client";

// Compact price-change log: every setJobPrices edit and every changeJobService
// swap, newest first. Source is the immutable audit log (actions
// job.price_overridden and job.service_changed), so this view can never
// disagree with the books. Same composite index (tenantId, action, createdAt).
import { useEffect, useState } from "react";
import Link from "next/link";
import { collection, onSnapshot, query, where, orderBy, limit } from "firebase/firestore";
import { COLLECTIONS } from "@autodeck/database";
import type { AuditLog } from "@autodeck/core";
import { db } from "../../../lib/firebase";
import { useAdminAuth } from "../../../lib/auth-context";
import { formatPaise } from "../../../lib/format";
import { PageHead } from "../../../experience/Office";

type Change = { label: string; fromPaise: number; toPaise: number };

function when(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} ${d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true })}`;
}

export default function PriceChangesPage() {
  const { claims } = useAdminAuth();
  const [entries, setEntries] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!claims) return undefined;
    setLoading(true);
    const q = query(
      collection(db, COLLECTIONS.auditLog()),
      where("tenantId", "==", claims.tenantId),
      where("action", "in", ["job.price_overridden", "job.service_changed"]),
      orderBy("createdAt", "desc"),
      limit(100),
    );
    return onSnapshot(
      q,
      (snap) => {
        setError(null);
        setEntries(snap.docs.map((d) => d.data() as AuditLog));
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      },
    );
  }, [claims]);

  if (loading) return <div className="ax-page"><PageHead eyebrow="Money" title="Price changes" /><div className="ax-panel" role="status">Loading price changes...</div></div>;
  if (error) return <div className="ax-page"><PageHead eyebrow="Money" title="Price changes" /><div className="ax-panel ax-empty" role="alert"><p className="ax-title">Records unavailable</p><p>{error}</p><button type="button" className="ax-button" onClick={() => window.location.reload()}>Retry</button></div></div>;

  return (
    <div className="ax-page">
      <PageHead eyebrow="Money" title="Price changes" kpis={[{ value: entries.length, label: "Edits" }]} />
      {entries.length === 0 ? (
        <div className="ax-panel ax-empty"><p className="ax-title">No price changes yet</p><p>When someone edits a job&apos;s price it appears here.</p></div>
      ) : (
        <div className="ax-panel" style={{ display: "grid", gap: 12 }}>
          {entries.map((e) => {
            const before = Number(e.before?.["totalAmount"] ?? 0);
            const after = Number(e.after?.["totalAmount"] ?? 0);
            const changes = Array.isArray(e.metadata?.["changes"]) ? (e.metadata["changes"] as Change[]) : [];
            const serviceSwap = e.action === "job.service_changed";
            const afterPart = e.metadata?.["mode"] === "raise_after_partial_payment";
            const detail = serviceSwap
              ? `${String(e.before?.["serviceName"] ?? "Previous service")} to ${String(e.after?.["serviceName"] ?? "New service")}`
              : changes.length > 1 ? changes.map((c) => `${c.label} ${formatPaise(c.toPaise)}`).join(" · ") : null;
            // Three lines: the money, why, and who. Everything else is on the job page and in the audit log.
            return (
              <div key={e.id} style={{ borderBottom: "1px solid var(--ax-border, #e5e2dc)", paddingBottom: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                  <strong>{formatPaise(before)} to {formatPaise(after)}{afterPart ? " · after part payment" : ""}</strong>
                  <span className="ax-sub">{when(e.createdAt)}</span>
                </div>
                {e.metadata?.["reason"] ? <div style={{ marginTop: 4 }}>{String(e.metadata["reason"])}</div> : null}
                {detail ? <div className="ax-sub" style={{ marginTop: 4 }}>{detail}</div> : null}
                <div className="ax-sub" style={{ marginTop: 4 }}>
                  {e.performedByName ?? e.performedBy}{" · "}<Link href={`/jobs/${e.entityId}`}>Open job</Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
