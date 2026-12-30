import { ObjectHeader } from "../../../ui/ObjectHeader";
import { StatePanel } from "../../../ui/StatePanel";
import { useState, useEffect } from "react";
import { useRouter } from "expo-router";
import { isClubSale, type Invoice, type Membership } from "@autodeck/core";
import { Panel, PanelRow } from "../../../ui/floor";
import { Loading, Notice, Screen } from "../../../ui/kit";
import { listenToMyMemberships } from "../../../lib/home-service";
import { listenToMyInvoices } from "../../../lib/invoice-service";
import { invoiceHref } from "../../../lib/invoice-display";
import { useAuth } from "../../../hooks/useAuth";

const STATUS_WORD: Partial<Record<Membership["status"], string>> = { active: "Now", pending: "Waiting for payment", expired: "Ended", cancelled: "Cancelled" };

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export default function MembershipHistoryScreen() {
  const router = useRouter();
  const auth = useAuth();
  const [bills, setBills] = useState<Invoice[]>([]);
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

  useEffect(() => {
    setBills([]);if (!uid || !tenantId) return;let alive=true;
    const stop=listenToMyInvoices(tenantId, uid, (rows) => { if (alive) setBills(rows.filter(isClubSale)); }, () => undefined);return()=>{alive=false;stop()};
  }, [uid, tenantId]);

  if (loading) return <Loading label="Opening history" />;
  if (error) return <Screen><Notice title="Could not load history" body={error} /></Screen>;

  const when = (m: Membership) => m.status === "cancelled"
    ? `Asked for on ${formatDate(m.createdAt)}${m.cancellationReason === "pending_payment_expired" ? ", payment not completed in time" : ""}`
    : m.startDate ? `${formatDate(m.startDate)}${m.endDate ? ` to ${formatDate(m.endDate)}` : ""}` : "Not started";
  return (
    <Screen header={<ObjectHeader object="club" title="Your plans over time" />}>
      {memberships.length === 0 ? <StatePanel compact icon="club" title="No plans yet" body="Plans you join show here." /> : <Panel>
        {memberships.map((m) => {
          const bill = bills.find((i) => i.membershipId === m.id);
          return <PanelRow key={m.id} object="club" title={m.tier.charAt(0).toUpperCase() + m.tier.slice(1)} sub={when(m)} value={STATUS_WORD[m.status] ?? m.status} {...(bill ? { word: "Bill", onPress: () => router.push(invoiceHref(bill.id)) } : {})} />;
        })}
      </Panel>}
    </Screen>
  );
}
