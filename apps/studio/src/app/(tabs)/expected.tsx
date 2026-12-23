// Expected cars: visits customers booked for a day and a time window (owner flow, 3 Dec 2026).
// "Car is here" opens the walk-in screen with the customer, car and services filled in.
import { useCallback, useState } from "react";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Segmented } from "../../components/Segmented";
import { FIRST_STUDIO_ID, VISIT_STATUS_LABEL, VISIT_WINDOWS, VISIT_WINDOW_LABEL, type VisitRequestRead } from "@autodeck/core";
import { Button, EmptyState, colors, radius, spacing, typography } from "@autodeck/ui";
import { useAuth } from "../../hooks/useAuth";
import { VisitProblemPhoto } from "../../components/visit-problem-photo";
import { CanvasTitle } from "../../components/CanvasTitle";
import { getExpectedVisits, markExpectedVisit, walkinFromVisit } from "../../lib/expected-visits";

const shift = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const longDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

export default function ExpectedVisits() {
  const auth = useAuth();
  const router = useRouter();
  const studioId = auth.status === "ready" ? (auth.claims.studioId ?? FIRST_STUDIO_ID) : null;
  const [day, setDay] = useState<string | null>(null);
  const [today, setToday] = useState<string | null>(null);
  const [rows, setRows] = useState<VisitRequestRead[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async (target: string | null) => {
    if (!studioId) return;
    setError("");
    try {
      const r = await getExpectedVisits(studioId, target ?? undefined);
      if (!target) setToday(r.day);
      setDay(r.day);
      setRows(r.requests);
    } catch {
      setError("Cars coming in could not load. Pull to refresh or try again.");
    }
  }, [studioId]);
  useFocusEffect(useCallback(() => { void load(day); }, [load, day]));

  async function act(row: VisitRequestRead, action: "arrived" | "no_show") {
    setBusy(row.id);
    setError("");
    try {
      const next = await markExpectedVisit(row, action);
      setRows((old) => old?.map((r) => (r.id === next.id ? next : r)) ?? null);
      if (action === "arrived") router.push(walkinFromVisit(next));
    } catch {
      setError("That was not saved. Refresh and try again.");
      void load(day);
    } finally {
      setBusy(null);
    }
  }

  const expected = rows?.filter((r) => r.status === "expected").length ?? 0;
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.xl, paddingBottom: 130, width: "100%", maxWidth: 1040, alignSelf: "center", gap: spacing.lg }}>
      <CanvasTitle eyebrow={day ? longDay(day) : "Loading"} title="Coming in" views={{ group: "comingIn", current: "/(tabs)/expected" }} />
      <Text style={{ ...typography.body, color: colors.textSecondary }}>
        Cars booked in the app. Tap Car is here when one arrives.
      </Text>
      <Button label="Scan check-in code" variant="secondary" onPress={() => router.push("/(tabs)/check-in")} />
      {today ? (
        <Segmented label="Day" value={day ?? today} options={[0, 1, 2].map((n) => { const d = shift(today, n); return { id: d, label: n === 0 ? "Today" : n === 1 ? "Tomorrow" : new Date(`${d}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", timeZone: "UTC" }) }; })} onChange={(d) => { setRows(null); setDay(d); }} />
      ) : null}
      {error ? <Text style={{ ...typography.bodyMedium, color: colors.error }}>{error}</Text> : null}
      {rows === null ? (
        <Text style={{ ...typography.body, color: colors.textSecondary }}>Loading…</Text>
      ) : rows.length === 0 ? (
        <EmptyState title="No cars booked for this day" message="Cars customers book in the app show here." fill={false} />
      ) : (
        <>
          <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>{expected} still to come</Text>
          {VISIT_WINDOWS.map((w) => {
            const group = rows.filter((r) => r.window === w);
            if (!group.length) return null;
            return (
              <View key={w} style={{ gap: spacing.sm }}>
                <Text style={{ ...typography.label, color: colors.textSecondary }}>{VISIT_WINDOW_LABEL[w].toUpperCase()}</Text>
                {group.map((row) => (
                  <View key={row.id} style={{ gap: spacing.xs, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, opacity: row.status === "expected" ? 1 : 0.6 }}>
                    <Text style={{ ...typography.label, color: row.status === "expected" ? colors.accent : colors.textSecondary }}>{VISIT_STATUS_LABEL[row.status]}</Text>
                    <Text style={{ ...typography.heading, color: colors.textPrimary }}>{row.vehicleLabel || "Car"}</Text>
                    <Text style={{ ...typography.body, color: colors.textPrimary }}>{row.customerName ?? "Customer"}{row.customerPhone ? ` · ${row.customerPhone}` : ""}</Text>
                    {row.lines.map((l) => (
                      <Text key={l.serviceId} style={{ ...typography.body, color: colors.textSecondary }}>{l.name}{l.inspection ? " · free inspection" : ""}</Text>
                    ))}
                    {row.problem ? <Text style={{ ...typography.body, color: colors.textPrimary }}>“{row.problem}”</Text> : null}
                    {row.photo ? <VisitProblemPhoto visitId={row.id} /> : null}
                    {row.status === "expected" ? (
                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.sm }}>
                        <Button label="Car is here" disabled={!!busy} onPress={() => void act(row, "arrived")} />
                        {row.customerPhone ? <Button label="Call" variant="ghost" onPress={() => void Linking.openURL(`tel:${row.customerPhone}`)} /> : null}
                        <Button label="Did not come" variant="ghost" disabled={!!busy} onPress={() => void act(row, "no_show")} />
                      </View>
                    ) : row.status === "arrived" ? (
                      <Button label="Open check-in" variant="ghost" onPress={() => router.push(walkinFromVisit(row))} />
                    ) : null}
                  </View>
                ))}
              </View>
            );
          })}
        </>
      )}
    </ScrollView>
  );
}
