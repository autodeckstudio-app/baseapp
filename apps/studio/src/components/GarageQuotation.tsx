// Garage quotation on an inspection job (owner flow, 2 Dec 2026): staff fill parts and labour, the office
// approves and sends it, the customer approves, then Start work unlocks. Staff never price for the customer
// directly; the server totals the lines and adds tax when the office sends.
import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { colors, spacing, radius, typography, Button } from "@autodeck/ui";
import { readableErrorMessage } from "@autodeck/ui/readable-error";
import { quoteDraftProblem, quoteDraftSubtotal, rupeesToPaise, QUOTE_LINE_KIND_LABEL, type Booking, type QuoteDraft, type QuoteLineKind } from "@autodeck/core";
import { listenToQuoteDraft, submitQuoteDraft } from "../lib/garage-quote";

type Row = { key: number; kind: QuoteLineKind; label: string; amount: string };
const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const STEPS = ["Check car", "Office", "Customer", "Said yes"] as const;

/** Which of the four steps the quotation is on (0-based). */
export function quoteStep(draft: QuoteDraft | null, booking: Pick<Booking, "quoteStatus">): number {
  if (booking.quoteStatus === "approved") return 3;
  if (booking.quoteStatus === "quoted" || booking.quoteStatus === "declined") return 2;
  if (draft?.state === "with_office") return 1;
  return 0;
}

function Stepper({ step }: { step: number }) {
  return (
    <View accessibilityLabel={`Quotation step ${step + 1} of 4: ${STEPS[step]}`} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      {STEPS.map((label, i) => (
        <View key={label} style={{ flex: 1, gap: 6 }}>
          <View style={{ height: 4, borderRadius: 2, backgroundColor: i <= step ? colors.accent : colors.border }} />
          <Text style={{ ...typography.caption, color: i === step ? colors.textPrimary : colors.textMuted, fontWeight: i === step ? "600" : "400" }}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

export function GarageQuotation({ booking }: { booking: Pick<Booking, "id" | "quoteStatus" | "totalAmount"> }) {
  const [draft, setDraft] = useState<{ id: string; value: QuoteDraft | null } | null>(null);
  const [readError, setReadError] = useState(false);
  const [editing, setEditing] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [findings, setFindings] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(null); setReadError(false); setEditing(false);
    return listenToQuoteDraft(booking.id, (value) => { setReadError(false); setDraft({ id: booking.id, value }); }, () => setReadError(true));
  }, [booking.id]);

  const current = draft?.id === booking.id ? draft.value : null;
  const loaded = draft?.id === booking.id;
  const locked = booking.quoteStatus === "approved" || booking.quoteStatus === "quoted" || booking.quoteStatus === "declined";
  const step = quoteStep(current, booking);
  const showForm = !locked && (editing || (loaded && (!current || current.state === "returned")));

  // Open the form pre-filled with the latest draft (or one empty part line).
  useEffect(() => {
    if (!showForm) return;
    if (rows.length) return;
    const start = current?.lines.length ? current.lines.map((l, i) => ({ key: i + 1, kind: l.kind, label: l.label, amount: String(l.amountPaise / 100) })) : [{ key: 1, kind: "part" as const, label: "", amount: "" }];
    setRows(start); setFindings(current?.findings ?? "");
  }, [showForm, current?.revision]);

  const parsed = useMemo(() => rows.map((r) => ({ kind: r.kind, label: r.label.trim(), amountPaise: rupeesToPaise(r.amount) ?? 0 })), [rows]);
  const subtotal = quoteDraftSubtotal(parsed);
  const problem = quoteDraftProblem(parsed, findings);


  async function send() {
    if (busy || problem) return;
    setBusy(true); setError(null);
    try {
      await submitQuoteDraft({ bookingId: booking.id, expectedRevision: current?.revision ?? 0, lines: parsed, findings: findings.trim() });
      setEditing(false); setRows([]);
    } catch (e) {
      setError(readableErrorMessage(e instanceof Error ? e.message : undefined, "The quotation did not reach the office. Try again.") ?? "The quotation did not reach the office. Try again.");
    } finally { setBusy(false); }
  }

  const input = { ...typography.body, color: colors.textPrimary, backgroundColor: colors.surfaceSunken, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, minHeight: 44 } as const;

  return (
    <View style={{ gap: spacing.md }}>
      <Stepper step={step} />
      {readError ? <Text style={{ ...typography.caption, color: colors.textSecondary }}>The quotation could not load. Reopen the job to try again.</Text> : null}
      {!loaded && !readError ? <Text style={{ ...typography.caption, color: colors.textMuted }}>Loading quotation…</Text> : null}

      {current?.state === "returned" && !locked ? (
        <View accessibilityRole="alert" style={{ padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.accentMuted }}>
          <Text style={{ ...typography.captionMedium, color: colors.textPrimary }}>The office sent this back</Text>
          <Text style={{ ...typography.body, color: colors.textPrimary }}>{current.returnNote}</Text>
        </View>
      ) : null}

      {showForm ? (
        <View style={{ gap: spacing.sm }}>
          <TextInput accessibilityLabel="What the inspection found" multiline value={findings} onChangeText={setFindings} placeholder="What did the inspection find? The customer reads this." placeholderTextColor={colors.textMuted} style={{ ...input, minHeight: 88, paddingVertical: spacing.sm, textAlignVertical: "top" }} />
          <QuoteLines rows={rows} setRows={setRows} input={input} />
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", paddingTop: spacing.xs, borderTopWidth: 1, borderTopColor: colors.border }}>
            <Text style={{ ...typography.caption, color: colors.textSecondary }}>Subtotal · GST added by the office</Text>
            <Text style={{ ...typography.priceSmall, color: colors.textPrimary }}>{rupees(subtotal)}</Text>
          </View>
          {error ? <Text accessibilityRole="alert" style={{ ...typography.caption, color: colors.error }}>{error}</Text> : null}
          <Button label="Send to office" onPress={() => void send()} loading={busy} disabled={!!problem} />
          {problem && rows.some((r) => r.label || r.amount) ? <Text style={{ ...typography.caption, color: colors.textMuted }}>{problem}</Text> : null}
          {editing ? <Button label="Cancel" variant="ghost" size="md" onPress={() => { setEditing(false); setRows([]); setError(null); }} /> : null}
        </View>
      ) : current ? (
        <View style={{ gap: 6 }}>
          {current.lines.map((l, i) => (
            <View key={i} style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.md }}>
              <Text style={{ ...typography.body, color: colors.textPrimary, flex: 1 }}><Text style={{ color: colors.textMuted }}>{QUOTE_LINE_KIND_LABEL[l.kind]} · </Text>{l.label}</Text>
              <Text style={{ ...typography.body, color: colors.textPrimary }}>{rupees(l.amountPaise)}</Text>
            </View>
          ))}
          <View style={{ flexDirection: "row", justifyContent: "space-between", paddingTop: spacing.xs, borderTopWidth: 1, borderTopColor: colors.border }}>
            <Text style={{ ...typography.caption, color: colors.textSecondary }}>{locked ? "Total with GST" : "Subtotal before GST"}</Text>
            <Text style={{ ...typography.priceSmall, color: colors.textPrimary }}>{rupees(locked ? booking.totalAmount : quoteDraftSubtotal(current.lines))}</Text>
          </View>
          <Text style={{ ...typography.caption, color: colors.textSecondary }}>
            {booking.quoteStatus === "approved" ? "Customer said yes. Start the work." : booking.quoteStatus === "declined" ? "Customer said no. Do no work: give the car back. The customer has been told to collect it." : booking.quoteStatus === "quoted" ? "Sent to the customer. Wait for their yes before any work." : "Waiting for the office OK."}
          </Text>
          {!locked && current.state === "with_office" ? <Button label="Edit quotation" variant="secondary" size="md" onPress={() => setEditing(true)} /> : null}
        </View>
      ) : null}
    </View>
  );
}

export type QuoteRow = Row;
/** Editable parts and labour lines, shared by the price form and "Add more work". */
export function QuoteLines({ rows, setRows, input }: { rows: Row[]; setRows: (f: (old: Row[]) => Row[]) => void; input: object }) {
  const add = (kind: QuoteLineKind) => setRows((old) => [...old, { key: Math.max(0, ...old.map((r) => r.key)) + 1, kind, label: "", amount: "" }]);
  const patch = (key: number, change: Partial<Row>) => setRows((old) => old.map((r) => (r.key === key ? { ...r, ...change } : r)));
  return (
    <>
      {rows.map((r, i) => (
        <View key={r.key} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Line ${i + 1}: ${QUOTE_LINE_KIND_LABEL[r.kind]}. Tap to switch.`} onPress={() => patch(r.key, { kind: r.kind === "part" ? "labour" : "part" })} style={{ minHeight: 44, minWidth: 68, borderRadius: radius.full, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center", backgroundColor: r.kind === "part" ? colors.surface : colors.accentMuted }}>
            <Text style={{ ...typography.captionMedium, color: colors.textPrimary }}>{QUOTE_LINE_KIND_LABEL[r.kind]}</Text>
          </Pressable>
          <TextInput accessibilityLabel={`Line ${i + 1} description`} value={r.label} onChangeText={(t) => patch(r.key, { label: t })} placeholder={r.kind === "part" ? "Part" : "Work"} placeholderTextColor={colors.textMuted} style={{ ...input, flex: 1, minWidth: 0 }} />
          <TextInput accessibilityLabel={`Line ${i + 1} amount in rupees`} value={r.amount} onChangeText={(t) => patch(r.key, { amount: t })} keyboardType="decimal-pad" placeholder="₹" placeholderTextColor={colors.textMuted} style={{ ...input, width: 92, textAlign: "right" }} />
          <Pressable accessibilityRole="button" accessibilityLabel={`Remove line ${i + 1}`} disabled={rows.length === 1} onPress={() => setRows((old) => old.filter((x) => x.key !== r.key))} style={{ minHeight: 44, minWidth: 36, alignItems: "center", justifyContent: "center", opacity: rows.length === 1 ? 0.3 : 1 }}>
            <Text style={{ ...typography.title, color: colors.textSecondary }}>×</Text>
          </Pressable>
        </View>
      ))}
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <Button label="+ Part" variant="ghost" size="md" fullWidth={false} onPress={() => add("part")} />
        <Button label="+ Labour" variant="ghost" size="md" fullWidth={false} onPress={() => add("labour")} />
      </View>
    </>
  );
}
