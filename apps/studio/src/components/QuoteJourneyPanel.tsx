// Garage quote on an inspected car (plan step 2, docs/GARAGE-QUOTES-PLAN.md): staff write the part and
// labour lines and the findings, the office checks the exact revision, and every step stays on the
// timeline. Nothing here prices for the customer: the server totals the lines in paise.
import { L } from "../lib/language";
import { useEffect, useMemo, useState } from "react";
import { Text, TextInput, View } from "react-native";
import { colors, spacing, radius, typography, Button } from "@autodeck/ui";
import {
  QUOTE_CHANNEL_LABEL,
  QUOTE_DRAFT_STATE_LABEL,
  QUOTE_EVENT_LABEL,
  QUOTE_LINE_KIND_LABEL,
  quoteDraftProblem,
  quoteDraftSubtotal,
  rupeesToPaise,
  type QuoteCommand,
  type QuoteJourney,
  type QuoteLineKind,
  type QuoteTimelineEntry,
} from "@autodeck/core";
import { QuoteLines, type QuoteRow } from "./GarageQuotation";

/** The staff view of a quote: the draft, the offer and the timeline, never the customer's copy. */
export type StudioQuoteRow = Pick<QuoteJourney, "id" | "version" | "phase" | "scope" | "offer" | "findings" | "draft" | "history" | "officeAnswer">;

const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const when = (at: number) => new Date(at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const byLabel = (by: string) => (by === "customer" ? "Customer" : by === "staff" ? "Floor" : "Office");
/** Staff can write a quote once the car is here, and again after the office sends one back. */
const WRITABLE_PHASES = new Set(["inspection_arrived", "inspection_completed", "declined"]);

export function QuoteJourneyPanel({ quote, busy, onCommand }: { quote: StudioQuoteRow; busy: boolean; onCommand: (command: QuoteCommand) => void }) {
  const draft = quote.draft ?? null;
  const writable = WRITABLE_PHASES.has(quote.phase);
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<QuoteRow[]>([]);
  const [findings, setFindings] = useState("");
  const editing = open || draft?.state === "returned";

  // Open the form on the last quote staff wrote, or one empty part line.
  useEffect(() => {
    if (!editing) return;
    setRows(draft?.lines.length ? draft.lines.map((l, i) => ({ key: i + 1, kind: l.kind, label: l.label, amount: String(l.amountPaise / 100) })) : [{ key: 1, kind: "part" as const, label: "", amount: "" }]);
    setFindings(draft?.findings ?? quote.findings ?? "");
  }, [editing, draft?.revision]);

  const parsed = useMemo(() => rows.map((r) => ({ kind: r.kind, label: r.label.trim(), amountPaise: rupeesToPaise(r.amount) ?? 0 })), [rows]);
  const problem = quoteDraftProblem(parsed, findings);
  const timeline: QuoteTimelineEntry[] = quote.history ?? [];

  const input = { ...typography.body, color: colors.textPrimary, backgroundColor: colors.surfaceSunken, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, minHeight: 44 } as const;

  return (
    <View style={{ gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border }}>
      <Text style={{ ...typography.captionMedium, color: colors.textPrimary }}>Quote on this car</Text>

      {draft?.returnNote ? (
        <View accessibilityRole="alert" style={{ padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.accentMuted }}>
          <Text style={{ ...typography.captionMedium, color: colors.textPrimary }}>The office sent this back</Text>
          <Text style={{ ...typography.body, color: colors.textPrimary }}>{draft.returnNote}</Text>
        </View>
      ) : null}

      {draft && !editing ? (
        <View style={{ gap: 6 }}>
          <Text style={{ ...typography.caption, color: colors.textSecondary }}>
            Staff quote · version {draft.revision} · {QUOTE_DRAFT_STATE_LABEL[draft.state]}
          </Text>
          {draft.lines.map((l, i) => (
            <View key={i} style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.md }}>
              <Text style={{ ...typography.body, color: colors.textPrimary, flex: 1 }}>
                <Text style={{ color: colors.textMuted }}>{QUOTE_LINE_KIND_LABEL[l.kind]} · </Text>
                {l.label}
              </Text>
              <Text style={{ ...typography.body, color: colors.textPrimary }}>{rupees(l.amountPaise)}</Text>
            </View>
          ))}
          <View style={{ flexDirection: "row", justifyContent: "space-between", paddingTop: spacing.xs, borderTopWidth: 1, borderTopColor: colors.border }}>
            <Text style={{ ...typography.caption, color: colors.textSecondary }}>Subtotal before GST</Text>
            <Text style={{ ...typography.priceSmall, color: colors.textPrimary }}>{rupees(quoteDraftSubtotal(draft.lines))}</Text>
          </View>
          <Text style={{ ...typography.caption, color: colors.textSecondary }}>
            {draft.state === "with_office"
              ? "Waiting for the office to check and send it."
              : draft.state === "returned"
                ? "Change the lines and send it again."
                : "Sent to the customer. Their answer shows here."}
          </Text>
          {writable && draft.state !== "returned" ? <Button label="Edit quote" variant="secondary" size="md" fullWidth={false} disabled={busy} onPress={() => setOpen(true)} /> : null}
        </View>
      ) : null}

      {editing && writable ? (
        <View style={{ gap: spacing.sm }}>
          <Text style={{ ...typography.caption, color: colors.textSecondary }}>Findings are visible to the customer. Keep internal notes out.</Text>
          <TextInput accessibilityLabel="What the inspection found" multiline value={findings} onChangeText={setFindings} placeholder="What did the inspection find?" placeholderTextColor={colors.textMuted} style={{ ...input, minHeight: 88, paddingVertical: spacing.sm, textAlignVertical: "top" }} />
          <QuoteLines rows={rows} setRows={setRows} input={input} />
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", paddingTop: spacing.xs, borderTopWidth: 1, borderTopColor: colors.border }}>
            <Text style={{ ...typography.caption, color: colors.textSecondary }}>Subtotal · GST added by the office</Text>
            <Text style={{ ...typography.priceSmall, color: colors.textPrimary }}>{rupees(quoteDraftSubtotal(parsed))}</Text>
          </View>
          <Button label="Send quote to office" disabled={busy || !!problem} loading={busy} onPress={() => { setOpen(false); onCommand({ kind: "draft", draftRevision: draft?.revision ?? 0, lines: parsed, findings: findings.trim() }); }} />
          {problem && rows.some((r) => r.label || r.amount) ? <Text style={{ ...typography.caption, color: colors.textMuted }}>{problem}</Text> : null}
          {open ? <Button label="Cancel" variant="ghost" size="md" fullWidth={false} disabled={busy} onPress={() => setOpen(false)} /> : null}
        </View>
      ) : null}

      {!draft && writable && !open ? (
        <View style={{ gap: spacing.sm }}>
          <Text style={{ ...typography.caption, color: colors.textSecondary }}>No quote on this car yet. Add the parts and work, then send it to the office.</Text>
          <Button label="Write the quote" size="md" fullWidth={false} disabled={busy} onPress={() => setOpen(true)} />
        </View>
      ) : null}

      {quote.offer ? (
        <View style={{ gap: 6 }}>
          <Text style={{ ...typography.caption, color: colors.textSecondary }}>Price sent to the customer · version {quote.offer.revision}</Text>
          {quote.offer.lines?.map((l, i) => (
            <View key={i} style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.md }}>
              <Text style={{ ...typography.body, color: colors.textPrimary, flex: 1 }}>
                <Text style={{ color: colors.textMuted }}>{QUOTE_LINE_KIND_LABEL[l.kind]} · </Text>
                {l.label}
              </Text>
              <Text style={{ ...typography.body, color: colors.textPrimary }}>{rupees(l.amountPaise)}</Text>
            </View>
          ))}
          <Text style={{ ...typography.body, color: colors.textPrimary }}>
            {rupees(quote.offer.totalPaise)} · {quote.offer.workingMinutes} working minutes
          </Text>
          {quote.officeAnswer ? (
            <Text style={{ ...typography.caption, color: colors.textSecondary }}>
              Office recorded the answer {QUOTE_CHANNEL_LABEL[quote.officeAnswer.channel].toLowerCase()}: {quote.officeAnswer.note}
            </Text>
          ) : null}
        </View>
      ) : null}

      {timeline.length ? (
        <View style={{ gap: 6 }}>
          <Text style={{ ...typography.captionMedium, color: colors.textPrimary }}><L>History</L></Text>
          {timeline.map((h, i) => (
            <View key={i} style={{ flexDirection: "row", gap: spacing.sm }}>
              <Text style={{ ...typography.caption, color: colors.textMuted, minWidth: 116 }}>{when(h.at)}</Text>
              <Text style={{ ...typography.caption, color: colors.textSecondary, flex: 1 }}>
                {QUOTE_EVENT_LABEL[h.event] ?? h.event} · {byLabel(h.by)}
                {h.note ? `: ${h.note}` : ""}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
