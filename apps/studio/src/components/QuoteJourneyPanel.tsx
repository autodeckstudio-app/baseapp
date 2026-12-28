// Price for a checked car (docs/GARAGE-QUOTES-PLAN.md): staff write the part and
// labour lines and the findings, the office checks the exact revision, and every step stays on the
// timeline. Nothing here prices for the customer: the server totals the lines in paise.
import { useEffect, useMemo, useState } from "react";
import { TextInput, View } from "react-native";
import { Button } from "@autodeck/ui";
import { floor } from "@autodeck/ui/tokens";
import {
  QUOTE_CHANNEL_LABEL,
  QUOTE_EVENT_LABEL,
  QUOTE_LINE_KIND_LABEL,
  quoteDraftProblem,
  quoteDraftSubtotal,
  teamMaySayNo,
  rupeesToPaise,
  type QuoteCommand,
  type QuoteJourney,
  type QuoteLineKind,
  type QuoteTimelineEntry,
  GST_ENABLED,
} from "@autodeck/core";
import { ListRow, Panel, Quiet, TextLink, TickRow, field } from "./floor-kit";
import { QuoteLines, type QuoteRow } from "./GarageQuotation";

/** The staff view of a quote: the draft, the offer and the timeline, never the customer's copy. */
export type StudioQuoteRow = Pick<QuoteJourney, "id" | "version" | "phase" | "scope" | "offer" | "findings" | "draft" | "history" | "officeAnswer">;

const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const when = (at: number) => new Date(at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const workTime = (minutes: number) => [Math.floor(minutes / 60) ? `${Math.floor(minutes / 60)} h` : "", minutes % 60 ? `${minutes % 60} min` : ""].filter(Boolean).join(" ") + " of work";
const byLabel = (by: string) => (by === "customer" ? "Customer" : by === "staff" ? "Team" : "Office");
/** Staff can write a quote once the car is here, and again after the office sends one back. */
const WRITABLE_PHASES = new Set(["inspection_arrived", "inspection_completed", "declined"]);

export function QuoteJourneyPanel({ quote, busy, onCommand, mayPrice = true }: { quote: StudioQuoteRow; busy: boolean; /** Washers and garage helpers read a price, they never write one or say no. */ mayPrice?: boolean; onCommand: (command: QuoteCommand) => void }) {
  const draft = quote.draft ?? null;
  const writable = mayPrice && WRITABLE_PHASES.has(quote.phase);
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<QuoteRow[]>([]);
  const [findings, setFindings] = useState("");
  const [mustOrder, setMustOrder] = useState(false);
  const [story, setStory] = useState(false);
  const [sayNo, setSayNo] = useState(false);
  const editing = open || (mayPrice && draft?.state === "returned");

  // Open the form on the last quote staff wrote, or one empty part line.
  useEffect(() => {
    if (!editing) return;
    setRows(draft?.lines.length ? draft.lines.map((l, i) => ({ key: i + 1, kind: l.kind, label: l.label, amount: String(l.amountPaise / 100) })) : [{ key: 1, kind: "part" as const, label: "", amount: "" }]);
    setFindings(draft?.findings ?? quote.findings ?? "");
    setMustOrder(draft?.mustOrder === true);
  }, [editing, draft?.revision]);

  const parsed = useMemo(() => rows.map((r) => ({ kind: r.kind, label: r.label.trim(), amountPaise: rupeesToPaise(r.amount) ?? 0 })), [rows]);
  const problem = quoteDraftProblem(parsed, findings);
  const timeline: QuoteTimelineEntry[] = quote.history ?? [];

  const lineRows = (lines: { kind: QuoteLineKind; label: string; amountPaise: number }[]) => lines.map((l, i) => <ListRow key={i} title={l.label} sub={QUOTE_LINE_KIND_LABEL[l.kind]} end={rupees(l.amountPaise)} tone="ink" />);

  return (
    <View style={{ gap: 14 }}>
      {draft?.returnNote ? <Panel><ListRow title="The office sent this back" sub={draft.returnNote} long /></Panel> : null}

      {draft && !editing && !(quote.offer && draft.state === "sent" && !writable) ? (
        <View style={{ gap: 10 }}>
          <Panel>
            <ListRow title="Our price" sub={draft.state === "with_office" ? "The office is checking it" : draft.state === "returned" ? "Change it and send it again" : "Sent to the customer"} />
            {lineRows(draft.lines)}
            {draft.mustOrder ? <ListRow title="We must order a part" /> : null}
            <ListRow title="Total" sub={GST_ENABLED ? "Before GST" : undefined} end={rupees(quoteDraftSubtotal(draft.lines))} tone="ink" />
          </Panel>
          {writable && draft.state !== "returned" ? <Button label="Change price" variant="secondary" disabled={busy} onPress={() => setOpen(true)} /> : null}
        </View>
      ) : null}

      {editing && writable ? (
        <View style={{ gap: 10 }}>
          <TextInput accessibilityLabel="What we found" multiline value={findings} onChangeText={setFindings} placeholder="What did you find? The customer reads this." placeholderTextColor={floor.soft} style={{ ...field, minHeight: 104, textAlignVertical: "top" }} />
          <QuoteLines rows={rows} setRows={setRows} input={field} />
          <Panel><ListRow title="Total" sub={GST_ENABLED ? "Before GST" : undefined} end={rupees(quoteDraftSubtotal(parsed))} tone="ink" /></Panel>
          <Panel><TickRow first on={mustOrder} label="We must order a part" onPress={() => setMustOrder((v) => !v)} /></Panel>
          {problem && rows.some((r) => r.label || r.amount) ? <Quiet>{problem}</Quiet> : null}
          <Button label="Send to office" disabled={busy || !!problem} loading={busy} onPress={() => { setOpen(false); onCommand({ kind: "draft", draftRevision: draft?.revision ?? 0, lines: parsed, findings: findings.trim(), ...(mustOrder ? { mustOrder: true } : {}) }); }} />
          {quote.phase === "inspection_arrived" ? <Button label="Send what we found, price later" variant="secondary" disabled={busy || !findings.trim()} onPress={() => { setOpen(false); onCommand({ kind: "findings", text: findings.trim() }); }} /> : null}
          {open ? <Button label="Cancel" variant="ghost" disabled={busy} onPress={() => setOpen(false)} /> : null}
        </View>
      ) : null}

      {quote.phase === "inspection_confirmed" && !sayNo ? <Button label="Car is here" loading={busy} onPress={() => onCommand({ kind: "arrive" })} /> : null}
      {!draft && writable && !open && !sayNo ? <Button label="Write price" disabled={busy} onPress={() => setOpen(true)} /> : null}

      {mayPrice && !editing && teamMaySayNo(quote) ? (sayNo ? (
        <View style={{ gap: 10 }}>
          <Quiet>The request closes and the customer is told we cannot do this one.</Quiet>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}><Button label="Keep it" variant="secondary" disabled={busy} onPress={() => setSayNo(false)} /></View>
            <View style={{ flex: 1 }}><Button label="Yes, say no" loading={busy} onPress={() => onCommand({ kind: "close" })} /></View>
          </View>
        </View>
      ) : <TextLink label="We cannot do this" disabled={busy} onPress={() => setSayNo(true)} />) : null}

      {quote.offer ? (
        <Panel>
          <ListRow title="Price the customer has" end={rupees(quote.offer.totalPaise)} endSub={workTime(quote.offer.workingMinutes)} tone="ink" />
          {lineRows(quote.offer.lines ?? [])}
          {quote.officeAnswer ? <ListRow title={`Answered ${QUOTE_CHANNEL_LABEL[quote.officeAnswer.channel].toLowerCase()}`} sub={quote.officeAnswer.note} long /> : null}
        </Panel>
      ) : null}

      {timeline.length ? (
        <Panel>
          <ListRow title="What happened" sub={QUOTE_EVENT_LABEL[timeline[timeline.length - 1]!.event]} end={story ? "Hide" : "See"} onPress={() => setStory((v) => !v)} />
          {story ? timeline.map((h, i) => <ListRow key={i} title={QUOTE_EVENT_LABEL[h.event] ?? h.event} sub={[byLabel(h.by), when(h.at), h.note].filter(Boolean).join(", ")} long />) : null}
        </Panel>
      ) : null}
    </View>
  );
}
