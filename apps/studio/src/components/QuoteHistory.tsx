// History for a car and for a customer (plan steps 2 and 3): every quote on the same car or by the same
// customer, whatever its stage, so the studio sees the whole story before writing a new one.
import { useState } from "react";
import { Text, View } from "react-native";
import { Button, colors, radius, spacing, typography } from "@autodeck/ui";
import { QUOTE_PHASE_LABEL, type QuoteJourney } from "@autodeck/core";

export type HistoryQuote = Pick<QuoteJourney, "id" | "phase" | "scope" | "offer">;
export type HistoryKey = { vehicleId: string } | { customerId: string };

const rupees = (paise: number) => `\u20b9${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/** Loads on demand: one list at a time, so the screen asks the server only for what staff opened. */
export function QuoteHistory({
  quote,
  busy,
  load,
}: {
  quote: Pick<QuoteJourney, "id" | "scope" | "customerId">;
  busy: boolean;
  load: (key: HistoryKey) => Promise<HistoryQuote[]>;
}) {
  const [open, setOpen] = useState<"car" | "customer" | null>(null);
  const [rows, setRows] = useState<HistoryQuote[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function show(kind: "car" | "customer") {
    if (open === kind) { setOpen(null); return; }
    setOpen(kind); setLoading(true); setError("");
    try {
      setRows(await load(kind === "car" ? { vehicleId: quote.scope.vehicleId } : { customerId: quote.customerId }));
    } catch { setError("History could not load. Try again."); }
    finally { setLoading(false); }
  }
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <Button label="History for this car" variant="ghost" size="md" fullWidth={false} disabled={busy || loading} onPress={() => void show("car")} />
        <Button label="History for this customer" variant="ghost" size="md" fullWidth={false} disabled={busy || loading} onPress={() => void show("customer")} />
      </View>
      {error ? <Text accessibilityRole="alert" style={{ ...typography.body, color: colors.error }}>{error}</Text> : null}
      {open && !loading && !error ? (rows.length ? (
        <View style={{ gap: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.md, backgroundColor: colors.surfaceSunken }}>
          <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>{open === "car" ? "Every quote on this car" : "Every quote for this customer"}</Text>
          {rows.map((r) => (
            <View key={r.id} style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.sm }}>
              <Text style={{ ...typography.body, color: colors.textPrimary, flex: 1 }}>{r.scope.coverage}{r.id === quote.id ? " \u00b7 this quote" : ""}</Text>
              <Text style={{ ...typography.caption, color: colors.textMuted }}>{QUOTE_PHASE_LABEL[r.phase]}{r.offer ? ` \u00b7 ${rupees(r.offer.totalPaise)}` : ""}</Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={{ ...typography.caption, color: colors.textMuted }}>{open === "car" ? "No other quote on this car yet." : "No other quote for this customer yet."}</Text>
      )) : null}
    </View>
  );
}
