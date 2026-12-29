// "Found something more": the team says what the car needs, the customer reads the reason and the price and says yes or no.
// Work comes from the price list, or is typed by people who write prices (paint that needs work before film, extra parts).
import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { onTheApp, quoteDraftSubtotal, rupeesToPaise, type ApprovalRequest, type Customer, type ServiceJob } from "@autodeck/core";
import { Button, StatusBadge, TextInput, formatPaise, statusTone } from "@autodeck/ui";
import { readableErrorMessage } from "@autodeck/ui/readable-error";
import { usePublishedServices } from "../hooks/usePublishedServices";
import { answerForCustomer, cancelApproval, createApproval } from "../lib/approval-service";
import { uploadJobPhoto } from "../lib/job-photo-upload";
import { pickList } from "../lib/pick-list";
import { CarPhotoField } from "./CarPhotoField";
import { Chips, ListRow, Note, Panel, Quiet, field, panel } from "./floor-kit";
import { QuoteLines, type QuoteRow } from "./GarageQuotation";

const SAID: Record<ApprovalRequest["status"], string> = { pending: "Waiting for a yes", approved: "They said yes", rejected: "They said no", expired: "No answer in time", cancelled: "Taken back" };
const blank = (): QuoteRow[] => [{ key: 1, kind: "labour", label: "", amount: "" }];
const said = (e: unknown, fallback: string) => readableErrorMessage(e instanceof Error ? e.message : undefined, fallback) ?? fallback;
type Way = "list" | "typed";
/** They answer here or on the phone, not in the app. */
export const isWithoutApp = (person: Customer | null): boolean => person !== null && !onTheApp(person);

/** One thing the customer was asked. Without the app they answer here or on the phone, and the team taps it in. */
export function AskedRow({ asked, noApp }: { asked: ApprovalRequest; noApp: boolean }) {
  const [busy, setBusy] = useState<string | null>(null), [error, setError] = useState<string | null>(null);
  const run = (key: string, act: () => Promise<unknown>) => { setBusy(key); setError(null); void act().catch((e) => setError(said(e, "Not saved. Try again."))).finally(() => setBusy(null)); };
  return (
    <View style={{ ...panel, padding: 14, gap: 10 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, fontWeight: "500" }}>{asked.serviceName}{asked.quantity > 1 ? ` x ${asked.quantity}` : ""}</Text>
        <StatusBadge label={SAID[asked.status] ?? asked.status} tone={statusTone(asked.status)} />
      </View>
      <Quiet>{asked.reason}</Quiet>
      <Quiet>{formatPaise(Math.abs(asked.priceImpact))} {asked.priceImpact < 0 ? "less" : "more"}, {formatPaise(asked.newTotal)} in all</Quiet>
      {error ? <Note bad>{error}</Note> : null}
      {asked.status !== "pending" ? null : <>
        {noApp ? <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}><Button label="They said no" size="md" variant="secondary" disabled={busy !== null} loading={busy === "no"} onPress={() => run("no", () => answerForCustomer(asked.id, "rejected"))} /></View>
          <View style={{ flex: 1 }}><Button label="They said yes" size="md" disabled={busy !== null} loading={busy === "yes"} onPress={() => run("yes", () => answerForCustomer(asked.id, "approved"))} /></View>
        </View> : null}
        <Button label="Take it back" size="md" variant="ghost" disabled={busy !== null} loading={busy === "back"} onPress={() => run("back", () => cancelApproval(asked.id))} />
      </>}
    </View>
  );
}

export function AskCustomer({ job, approvals, person, prices, typedFirst, blocked, owner, tenantId }: { job: ServiceJob; approvals: ApprovalRequest[]; person: Customer | null; /** This person writes prices. */ prices: boolean; typedFirst: boolean; /** The first price still waits for a yes. */ blocked: boolean; owner: string | null; tenantId: string | null }) {
  const [open, setOpen] = useState(false), [way, setWay] = useState<Way>(prices && typedFirst ? "typed" : "list");
  const list = usePublishedServices(owner, tenantId, open && way === "list");
  const [pick, setPick] = useState<string | null>(null), [query, setQuery] = useState(""), [rows, setRows] = useState<QuoteRow[]>(blank);
  const [why, setWhy] = useState(""), [photo, setPhoto] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const sentPhoto = useRef<{ photo: Blob; path: string } | null>(null);
  useEffect(() => { setPick(null); }, [list.revision]);
  const noApp = isWithoutApp(person);
  const lines = rows.map((r) => ({ kind: r.kind, label: r.label.trim(), amountPaise: rupeesToPaise(r.amount) ?? 0 }));
  const chosen = way === "list" ? !list.loading && !list.error && list.services.some((s) => s.id === pick) : lines.every((l) => l.label && l.amountPaise > 0);
  const hits = pickList(list.services, query, pick);

  async function send() {
    if (busy || !chosen || !why.trim() || (way === "list" && !list.isCurrent())) return;
    setBusy(true); setMsg(null);
    try {
      if (photo && sentPhoto.current?.photo !== photo) sentPhoto.current = { photo, path: await uploadJobPhoto("issueCarPhotoUploadUrl", job.id, photo) };
      await createApproval({ jobId: job.id, reason: why.trim(), ...(way === "list" ? { serviceId: pick! } : { lines }), ...(photo && sentPhoto.current ? { photos: [sentPhoto.current.path] } : {}) });
      setOpen(false); setPick(null); setQuery(""); setRows(blank()); setWhy(""); setPhoto(null); sentPhoto.current = null;
      setMsg({ text: noApp ? "Saved. Ask them now, then tap their answer." : "Sent. Do this work only after they say yes." });
    } catch (e) { setMsg({ text: said(e, "Not sent. Try again."), bad: true }); }
    finally { setBusy(false); }
  }

  return (
    <View style={{ gap: 12 }}>
      {approvals.map((a) => <AskedRow key={a.id} asked={a} noApp={noApp} />)}
      {!approvals.length && !open && !msg ? <Quiet>Nothing asked yet.</Quiet> : null}
      {msg && (msg.bad || approvals.some((a) => a.status === "pending")) ? <Note {...(msg.bad ? { bad: true } : {})}>{msg.text}</Note> : null}
      {blocked ? <Quiet>The customer must say yes to the first price before you ask for more work.</Quiet> : !open ? <Button label="Ask the customer" onPress={() => { setMsg(null); setOpen(true); }} /> : <>
        {prices ? <Chips label="Where the price comes from" value={way} options={[{ id: "list", label: "From the price list" }, { id: "typed", label: "Type the work" }]} onChange={(w) => setWay(w)} /> : null}
        {way === "typed" ? <QuoteLines rows={rows} setRows={setRows} input={field} /> : <>
          {list.services.length > 6 ? <TextInput label="Find a service" placeholder="Type a name, e.g. ceramic" value={query} onChangeText={setQuery} /> : null}
          {list.loading ? <Quiet>Loading services</Quiet> : null}
          {list.error ? <><Note bad>{list.error}</Note><Button label="Load again" size="md" variant="secondary" onPress={list.refresh} /></> : null}
          {hits.length ? <Panel>{hits.map((s) => <ListRow key={s.id} title={s.name} end={pick === s.id ? "Picked" : "Pick"} tone={pick === s.id ? "ink" : "link"} onPress={() => setPick(s.id)} />)}</Panel> : query.trim() && !list.loading ? <Quiet>No service matches “{query.trim()}”.</Quiet> : null}
        </>}
        <TextInput label="Why" placeholder="What did you find? The customer reads this." value={why} onChangeText={setWhy} multiline />
        <CarPhotoField label="Photo" photo={photo} busy={busy} onPick={setPhoto} />
        {way === "typed" && chosen ? <Quiet>{formatPaise(quoteDraftSubtotal(lines))} more. The customer must say yes first.</Quiet> : null}
        <Button label="Send for a yes" onPress={() => void send()} loading={busy} disabled={!chosen || !why.trim() || busy} />
        <Button label="Cancel" variant="ghost" onPress={() => { setOpen(false); setMsg(null); }} />
      </>}
    </View>
  );
}
