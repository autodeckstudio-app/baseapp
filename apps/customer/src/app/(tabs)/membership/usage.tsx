import { ObjectHeader } from "../../../ui/ObjectHeader";
import { StatePanel } from "../../../ui/StatePanel";
import { useState, useEffect, useCallback, useRef } from "react";
import { listOwnerKey } from "../../../lib/owner-key";
import { useRouter } from "expo-router";
import type { Membership, MembershipUsage } from "@autodeck/core";
import { Panel, PanelRow } from "../../../ui/floor";
import { Button, Loading, Notice, Screen, rupees } from "../../../ui/kit";
import { useAuth } from "../../../hooks/useAuth";
import { listenToMyJobs } from "../../../lib/job-service";
import { listenToMyInvoices } from "../../../lib/invoice-service";
import { getServiceCatalogue } from "../../../lib/catalogue-service";
import { visitAlso, visitServices, visitTitle } from "../../../lib/visit-services";
import type { Invoice, ServiceJob } from "@autodeck/core";
import { getMyMemberships, getMembershipUsage } from "../../../lib/membership-service";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export default function MembershipUsageScreen() {
  const router = useRouter();
  const auth = useAuth();
  const ownerKey=listOwnerKey(auth);
  const owner=auth.status==='ready'&&ownerKey?`${auth.claims.tenantId}:${auth.user.uid}:${ownerKey.key}`:null;const currentOwner=useRef(owner);currentOwner.current=owner;const generation=useRef(0);
  const [usage, setUsage] = useState<MembershipUsage[]>([]);
  const [first, setFirst] = useState<Membership["countedWash"]>(undefined);
  const [jobs, setJobs] = useState<ServiceJob[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    setJobs([]);setInvoices([]);setNames({});if (auth.status !== "ready" || !ownerKey) return undefined;let alive=true;
    const noop = () => undefined;
    const a = listenToMyJobs(auth.claims.tenantId, ownerKey.key, rows=>{if(alive)setJobs(rows)}, noop);
    const b = listenToMyInvoices(auth.claims.tenantId, ownerKey.key, rows=>{if(alive)setInvoices(rows)}, noop);
    void getServiceCatalogue().then((all) => alive&&setNames(Object.fromEntries(all.map((x) => [x.id, x.name])))).catch(noop);
    return () => {alive=false; a(); b(); };
  }, [owner]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const gen=++generation.current;setUsage([]);setFirst(undefined);if(!owner){setLoading(false);setError("Sign in to see your membership usage.");return;}setLoading(true);
    setError(null);
    try {
      const memberships = await getMyMemberships();if(gen!==generation.current||currentOwner.current!==owner)return;
      const current = memberships.find((m) => m.status === "active");
      if (!current) {
        setUsage([]);
        return;
      }
      const rows=await getMembershipUsage(current.id);if(gen===generation.current&&currentOwner.current===owner){setUsage(rows);setFirst(current.countedWash);}
    } catch (err) {
      if(gen===generation.current&&currentOwner.current===owner)setError("Your membership usage could not load. Try again.");
    } finally {
      if(gen===generation.current&&currentOwner.current===owner)setLoading(false);
    }
  }, [owner]);

  useEffect(() => {
    void load();return()=>{generation.current++};
  }, [load]);

  const uses = usage.length + (first ? 1 : 0);
  if (loading) return <Loading label="Opening usage" />;
  if (error) return <Screen><Notice title="Could not load usage" body={error} action={<Button icon="refresh" label="Retry" onPress={()=>void load()}/>} /></Screen>;

  return (
    <Screen header={<ObjectHeader object="club" title="What you used" sub={uses ? `${uses} ${uses === 1 ? "use" : "uses"} on this plan` : null} />}>
      {usage.length === 0 && !first ? <StatePanel compact icon="wash" title="Nothing used yet" body="Every wash and saving on your plan shows here." /> : <Panel>
        {usage.map((u) => {
          const job = jobs.find((j) => j.id === u.jobId);
          const svc = job ? visitServices(job, invoices.find((x) => x.jobId === job.id), names) : [];
          const wash = u.usageType === "wash";
          return <PanelRow key={u.id} object={wash ? "wash" : "gift"} title={svc.length ? visitTitle(svc) : wash ? "Wash used" : "Money off"} sub={[wash ? "Wash from your plan" : "Member discount", formatDate(u.usedAt), svc.length ? visitAlso(svc) : null].filter(Boolean).join(", ")} value={rupees(u.valueRedeemed)} />;
        })}
        {first ? <PanelRow object="wash" title="Your first wash" sub={`Paid on the day you joined, ${formatDate(`${first.day}T06:30:00Z`)}`} value={rupees(first.paise)} /> : null}
      </Panel>}
      <Panel><PanelRow object="club" title="Your plans over time" word="Open" label="Plan history" onPress={() => router.push("/(tabs)/membership/history")} /></Panel>
    </Screen>
  );
}
