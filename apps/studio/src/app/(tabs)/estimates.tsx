// Estimates: the same walk-in estimate list the office desk has, so the studio that prepares an
// estimate sees how many times it went out and what each earlier amount was.
import { useCallback, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { FIRST_STUDIO_ID, intakeOfferLine, intakeStateLabel, type VisitIntakeHistoryRow, type VisitIntakeOfficeRow, type VisitIntakeOrphan } from "@autodeck/core";
import { Button, EmptyState, colors, radius, spacing, typography } from "@autodeck/ui";
import { useAuth } from "../../hooks/useAuth";
import { CanvasTitle } from "../../components/CanvasTitle";
import { readVisitIntakeHistory, readVisitIntakePage } from "../../lib/visit-intake-service";

const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN")}`;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const card = { gap: spacing.xs, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface } as const;

export default function Estimates() {
  const auth = useAuth();
  const studioId = auth.status === "ready" ? (auth.claims.studioId ?? FIRST_STUDIO_ID) : null;
  const [rows, setRows] = useState<VisitIntakeOfficeRow[] | null>(null);
  const [orphans, setOrphans] = useState<VisitIntakeOrphan[]>([]);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<{ customerId: string; rows: VisitIntakeHistoryRow[]; error: string } | null>(null);

  const load = useCallback(async () => {
    if (!studioId) return;
    setError("");
    try {
      const page = await readVisitIntakePage({ studioId });
      setRows(page.intakes);
      setOrphans(page.orphaned);
    } catch {
      setError("Estimates could not load. Try again.");
    }
  }, [studioId]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function openHistory(customerId: string) {
    if (!studioId) return;
    if (history?.customerId === customerId) { setHistory(null); return; }
    setHistory({ customerId, rows: [], error: "" });
    try {
      const h = await readVisitIntakeHistory({ studioId, customerId });
      setHistory({ customerId, rows: h.estimates, error: "" });
    } catch {
      setHistory({ customerId, rows: [], error: "Quote history could not load. Try again." });
    }
  }

  const now = Date.now();
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.xl, paddingBottom: 130, width: "100%", maxWidth: 1040, alignSelf: "center", gap: spacing.lg }}>
      <CanvasTitle eyebrow="Walk-in" title="Quotes" views={{ group: "quotes", current: "/(tabs)/estimates" }} />
      <Text style={{ ...typography.body, color: colors.textSecondary }}>
        Every estimate sent to a customer, how many times it went out and what each earlier amount was, so a new quote never goes above or below what was already offered.
      </Text>
      {error ? <Text style={{ ...typography.bodyMedium, color: colors.error }}>{error}</Text> : null}
      {orphans.length ? (
        <View style={{ ...card, borderColor: colors.warning ?? colors.border }}>
          <Text style={{ ...typography.heading, color: colors.textPrimary }}>Estimates that need review</Text>
          <Text style={{ ...typography.body, color: colors.textSecondary }}>The customer or car on these no longer exists, so they cannot be quoted or answered. They are left out of the list below, not deleted.</Text>
          {orphans.map((o) => (
            <Text key={o.id} style={{ ...typography.body, color: colors.textPrimary }}>{o.customerName} · {o.reason === "car_missing" ? "Car deleted" : "Customer record missing"} · revision {o.revision}{o.totalAmount === null ? "" : ` · ${rupees(o.totalAmount)}`}</Text>
          ))}
        </View>
      ) : null}
      {rows === null ? (
        <Text style={{ ...typography.body, color: colors.textSecondary }}>Loading…</Text>
      ) : rows.length === 0 ? (
        <EmptyState title="No open estimates" message="Estimates waiting on a customer show here." fill={false} />
      ) : rows.map((r) => (
        <View key={r.id} style={card}>
          <Text style={{ ...typography.label, color: colors.accent }}>{intakeStateLabel(r.status, r.expiresAt, now).toUpperCase()}</Text>
          <Text style={{ ...typography.heading, color: colors.textPrimary }}>{r.customerName ?? "Customer"} · {r.vehicleLabel || "Car"}</Text>
          {r.newQuoteRequestedAt ? <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>Customer asked for a new estimate · {day(r.newQuoteRequestedAt)}</Text> : null}
          {r.lines.map((l) => <Text key={l.id} style={{ ...typography.body, color: colors.textSecondary }}>{l.name} · {l.totalAmount === null ? "Quote needed" : rupees(l.totalAmount)}</Text>)}
          {r.totalAmount !== null ? <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>Total {rupees(r.totalAmount)}</Text> : null}
          <Text style={{ ...typography.caption, color: colors.textMuted }}>{intakeOfferLine({ offerCount: r.offerCount, lastOfferedTotalPaise: r.lastOfferedTotalPaise, revision: r.revision, revisions: [] }, rupees)}</Text>
          <View style={{ flexDirection: "row", marginTop: spacing.sm }}>
            <Button label={history?.customerId === r.customerId ? "Hide quote history" : "Quote history"} variant="ghost" onPress={() => void openHistory(r.customerId)} />
          </View>
          {history?.customerId === r.customerId ? (
            history.error ? <Text style={{ ...typography.body, color: colors.error }}>{history.error}</Text> : (
              <View style={{ gap: spacing.xs }}>
                <Text style={{ ...typography.caption, color: colors.textMuted }}>Every estimate for this customer, whatever its state</Text>
                {history.rows.map((e) => (
                  <View key={e.id}>
                    <Text style={{ ...typography.body, color: colors.textPrimary }}>{day(e.createdAt)} · {intakeStateLabel(e.status, e.expiresAt, now)} · rev {e.revision}</Text>
                    <Text style={{ ...typography.caption, color: colors.textMuted }}>{intakeOfferLine(e, rupees)}</Text>
                  </View>
                ))}
              </View>
            )
          ) : null}
        </View>
      ))}
    </ScrollView>
  );
}
