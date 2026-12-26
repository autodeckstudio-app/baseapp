"use client";
import { useState } from "react";
import type { ApprovalRequest } from "@autodeck/core";
import { Row, Rows, Sec } from "../experience/office-kit";
import { answerExtraWork } from "../lib/extra-work-service";
import { formatDateTime, formatPaise } from "../lib/format";
import { statusLabel } from "../lib/status-label";

/** What the customer was asked about during the visit, and what they said. Office can tap in an answer given in person or on the phone. */
export function ExtraWork({ approvals }: { approvals: ApprovalRequest[] }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const waiting = approvals.filter((a) => a.status === "pending");
  const say = async (id: string, decision: "approved" | "rejected") => {
    if (busy) return;
    setBusy(true); setError(null);
    try { await answerExtraWork(id, decision); } catch (e) { setError(e instanceof Error ? e.message : "Not saved. Try again."); } finally { setBusy(false); }
  };
  return <Sec title="Asked and changed">
    <Rows>{approvals.map((a) => <Row key={a.id} title={a.serviceName} sub={`${statusLabel(a.status)}, asked ${formatDateTime(a.createdAt)}`} end={a.priceImpact < 0 ? `${formatPaise(-a.priceImpact)} less` : formatPaise(a.priceImpact)} tone="plain" />)}</Rows>
    {waiting.map((a) => <section key={a.id} className="of-card of-block of-asked">
      <p className="of-soft">{waiting.length > 1 ? `${a.serviceName}: did` : "Did"} they answer you in person or on the phone?</p>
      <div className="of-acts">
        <button type="button" className="of-btn" disabled={busy} onClick={() => void say(a.id, "approved")}>{`Yes, add ${formatPaise(a.priceImpact)}`}</button>
        <button type="button" className="of-btn" disabled={busy} onClick={() => void say(a.id, "rejected")}>They said no</button>
      </div>
    </section>)}
    {error ? <p role="alert" className="of-error">{error}</p> : null}
  </Sec>;
}
