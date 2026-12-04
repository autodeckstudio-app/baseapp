// "Add more work" on a garage car the customer already said yes to: staff type the extra parts and labour,
// the server prices it (tax added) and the customer gets a new price to say yes or no. Work stays as agreed until then.
import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { colors, spacing, radius, typography, Button } from "@autodeck/ui";
import { readableErrorMessage } from "@autodeck/ui/readable-error";
import { quoteDraftSubtotal, rupeesToPaise } from "@autodeck/core";
import { createApproval } from "../lib/approval-service";
import { QuoteLines, type QuoteRow } from "./GarageQuotation";

const fresh = (): QuoteRow[] => [{ key: 1, kind: "part", label: "", amount: "" }];

export function GarageExtraWork({ jobId }: { jobId: string }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<QuoteRow[]>(fresh);
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const lines = rows.map((r) => ({ kind: r.kind, label: r.label.trim(), amountPaise: rupeesToPaise(r.amount) ?? 0 }));
  const ok = why.trim().length > 0 && lines.every((l) => l.label && l.amountPaise > 0);
  const input = { ...typography.body, color: colors.textPrimary, backgroundColor: colors.surfaceSunken, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, minHeight: 44 } as const;

  async function send() {
    setBusy(true); setMsg(null);
    try {
      await createApproval({ jobId, lines, reason: why.trim() });
      setOpen(false); setRows(fresh()); setWhy(""); setMsg("Sent. The customer gets the new price. Do this work only after they say yes.");
    } catch (e) { setMsg(readableErrorMessage(e instanceof Error ? e.message : undefined, "Not sent. Try again.") ?? "Not sent. Try again."); }
    finally { setBusy(false); }
  }

  if (!open) return <View style={{ gap: spacing.xs }}><Button label="Add more work" variant="secondary" size="md" onPress={() => setOpen(true)} />{msg ? <Text style={{ ...typography.caption, color: colors.textSecondary }}>{msg}</Text> : null}</View>;
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>Add more work</Text>
      <TextInput accessibilityLabel="Why this work is needed" multiline value={why} onChangeText={setWhy} placeholder="What did you find? The customer reads this." placeholderTextColor={colors.textMuted} style={{ ...input, minHeight: 72, paddingVertical: spacing.sm, textAlignVertical: "top" }} />
      <QuoteLines rows={rows} setRows={setRows} input={input} />
      <Text style={{ ...typography.caption, color: colors.textSecondary }}>Extra ₹{(quoteDraftSubtotal(lines) / 100).toLocaleString("en-IN")} before GST. The customer must say yes first.</Text>
      {msg ? <Text accessibilityRole="alert" style={{ ...typography.caption, color: colors.error }}>{msg}</Text> : null}
      <Button label="Send new price to customer" onPress={() => void send()} loading={busy} disabled={!ok || busy} />
      <Button label="Cancel" variant="ghost" size="md" onPress={() => { setOpen(false); setMsg(null); }} />
    </View>
  );
}
