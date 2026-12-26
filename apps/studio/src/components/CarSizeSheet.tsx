// The car is bigger or smaller than it was booked. A bigger car costs more only after the customer says yes;
// a smaller one is saved at once and the price goes down with it.
import { useState } from "react";
import { View } from "react-native";
import { CAR_SIZES, bookedServiceIds, carSizeOf, segmentLabel, sizeChange, type ApprovalRequest, type Customer, type ServiceJob, type VehicleCategory } from "@autodeck/core";
import { Button, formatPaise } from "@autodeck/ui";
import { readableErrorMessage } from "@autodeck/ui/readable-error";
import { usePublishedServices } from "../hooks/usePublishedServices";
import { createApproval } from "../lib/approval-service";
import { AskedRow, isWithoutApp } from "./AskCustomer";
import { ListRow, Note, Panel, Quiet } from "./floor-kit";

export function CarSizeSheet({ job, approvals, person, owner, tenantId }: { job: ServiceJob; approvals: ApprovalRequest[]; person: Customer | null; owner: string | null; tenantId: string | null }) {
  const list = usePublishedServices(owner, tenantId, true), ids = bookedServiceIds(job);
  const booked = list.services.filter((s) => ids.includes(s.id)), now = carSizeOf(job), noApp = isWithoutApp(person);
  const [pick, setPick] = useState<VehicleCategory | null>(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const asked = approvals.find((a) => a.carSize && a.status === "pending");
  const more = (to: VehicleCategory) => sizeChange(job, booked, to).paise;
  const said = (paise: number) => (paise > 0 ? `${formatPaise(paise)} more` : paise < 0 ? `${formatPaise(-paise)} less` : "Same price");
  const known = !list.loading && !list.error && booked.length > 0, asks = pick !== null && known && more(pick) > 0;

  async function save() {
    if (!pick || busy) return;
    setBusy(true); setMsg(null);
    try {
      const r = await createApproval({ jobId: job.id, carSize: pick });
      setPick(null);
      setMsg({ text: r.asked ? (noApp ? "Saved. Ask them now, then tap their answer." : "Sent. Start the work only after they say yes.") : r.lessPaise ? `Saved. The price is ${formatPaise(r.lessPaise)} less now.${r.refundPaise ? " The office sends the money back." : ""}` : "Saved. The price stays the same." });
    } catch (e) { setMsg({ text: readableErrorMessage(e instanceof Error ? e.message : undefined, "Not saved. Try again.") ?? "Not saved. Try again.", bad: true }); }
    finally { setBusy(false); }
  }

  return (
    <View style={{ gap: 12 }}>
      {msg ? <Note {...(msg.bad ? { bad: true } : {})}>{msg.text}</Note> : null}
      {asked ? <AskedRow asked={asked} noApp={noApp} /> : <>
        <Quiet>Booked as {segmentLabel(now) ?? "another size"}. Pick the right size.</Quiet>
        <Panel label="Car size">{CAR_SIZES.filter((s) => s.value !== now).map((s) => <ListRow key={s.key} title={s.label} {...(known ? { sub: said(more(s.value)) } : {})} end={pick === s.value ? "Picked" : "Pick"} tone={pick === s.value ? "ink" : "link"} onPress={() => { setMsg(null); setPick(s.value); }} />)}</Panel>
        {list.error ? <Quiet>The price difference did not load. The server still works it out.</Quiet> : null}
        <Button label={asks ? "Ask the customer" : "Save size"} disabled={!pick || busy || list.loading} loading={busy} onPress={() => void save()} />
      </>}
    </View>
  );
}
