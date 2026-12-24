import { ObjectHeader } from "../../../ui/ObjectHeader";
import { StatePanel } from "../../../ui/StatePanel";
import { useState, useEffect } from "react";
import type { Membership } from "@autodeck/core";
import { Panel, PanelRow } from "../../../ui/floor";
import { Loading, Notice, Screen } from "../../../ui/kit";
import { listenToMyMemberships } from "../../../lib/home-service";
import { useAuth } from "../../../hooks/useAuth";

const STATUS_WORD: Partial<Record<Membership["status"], string>> = { active: "Now", pending: "Waiting for payment", expired: "Ended", cancelled: "Cancelled" };

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export default function MembershipHistoryScreen() {
  const auth = useAuth();
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const uid = auth.status === "ready" ? auth.customerDocId : null;
  const tenantId = auth.status === "ready" ? auth.claims.tenantId : null;

  useEffect(() => {
    setMemberships([]);setError(null);if (!uid || !tenantId) {setLoading(false);setError("Sign in to see your membership history.");return;}let alive=true;
    setLoading(true);
    setError(null);
    const stop=listenToMyMemberships(
      tenantId,
      uid,
      (rows) => {
        if(!alive)return;setMemberships([...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
        setLoading(false);
      },
      (e) => {
        if(!alive)return;setError("Your membership history could not load. Try again.");
        setLoading(false);
      },
    );return()=>{alive=false;stop()};
  }, [uid, tenantId]);

  if (loading) return <Loading label="Opening history" />;
  if (error) return <Screen><Notice title="Could not load history" body={error} /></Screen>;

  const when = (m: Membership) => m.status === "cancelled"
    ? `Asked for on ${formatDate(m.createdAt)}${m.cancellationReason === "pending_payment_expired" ? ", payment not completed in time" : ""}`
    : m.startDate ? `${formatDate(m.startDate)}${m.endDate ? ` to ${formatDate(m.endDate)}` : ""}` : "Not started";
  return (
    <Screen header={<ObjectHeader object="club" title="Your plans over time" />}>
      {memberships.length === 0 ? <StatePanel compact icon="club" title="No plans yet" body="Plans you join show here." /> : <Panel>
        {memberships.map((m) => <PanelRow key={m.id} object="club" title={m.tier.charAt(0).toUpperCase() + m.tier.slice(1)} sub={when(m)} value={STATUS_WORD[m.status] ?? m.status} />)}
      </Panel>}
    </Screen>
  );
}
