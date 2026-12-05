"use client";

// Compact price-change log: every setJobPrices edit, newest first.
// Source is the immutable audit log (action job.price_overridden), so this
// view can never disagree with the books.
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
      where("action", "==", "job.price_overridden"),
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
      <p className="ax-note" style={{ marginTop: 0 }}>Every job price edit, who made it and why. From the audit log, so entries can&apos;t be changed or removed.</p>
      {entries.length === 0 ? (
        <div className="ax-panel ax-empty"><p className="ax-title">No price changes yet</p><p>When someone edits a job&apos;s price it appears here.</p></div>
      ) : (
        <div className="ax-panel" style={{ display: "grid", gap: 12 }}>
          {entries.map((e) => {
            const before = Number(e.before?.["totalAmount"] ?? 0);
            const after = Number(e.after?.["totalAmount"] ?? 0);
            const up = after > before;
            const changes = Array.isArray(e.metadata?.["changes"]) ? (e.metadata["changes"] as Change[]) : [];
            const mode = e.metadata?.["mode"] === "raise_after_partial_payment" ? "Raise after part payment" : "Before payment";
            const acked = e.metadata?.["customerAcknowledged"] === true;
            const resets = Array.isArray(e.metadata?.["resetApprovalIds"]) ? (e.metadata["resetApprovalIds"] as unknown[]).length : 0;
            return (
              <div key={e.id} style={{ borderBottom: "1px solid var(--ax-border, #e5e2dc)", paddingBottom: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                  <span>
                    <strong>{formatPaise(before)} → {formatPaise(after)}</strong>{" "}
                    <span className="ax-sub">{up ? "up" : "down"} {formatPaise(Math.abs(after - before))}</span>
                  </span>
                  <span className="ax-sub">{when(e.createdAt)}</span>
                </div>
                <div className="ax-sub" style={{ marginTop: 4 }}>
                  <Link href={`/jobs/${e.entityId}`}>Job {e.entityId.slice(0, 8)}</Link>
                  {" · "}{e.performedByName ?? e.performedBy}
                  {" · "}{mode}{acked ? " · customer approved in app" : ""}{resets ? ` · ${resets} added service${resets > 1 ? "s" : ""} sent back for approval` : ""}
                </div>
                {changes.length ? (
                  <div className="ax-sub" style={{ marginTop: 4 }}>
                    {changes.map((c, i) => <span key={i}>{i ? " · " : ""}{c.label}: {formatPaise(c.fromPaise)} → {formatPaise(c.toPaise)}</span>)}
                  </div>
                ) : null}
                {e.metadata?.["reason"] ? <div className="ax-sub" style={{ marginTop: 4 }}>Reason: {String(e.metadata["reason"])}</div> : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
