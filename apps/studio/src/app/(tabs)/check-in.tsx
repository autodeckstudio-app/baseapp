// A customer shows their check-in code: scan it or type it, see the car, open the arrival screen.
import { useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { FIRST_STUDIO_ID } from "@autodeck/core";
import { Button, TextInput, colors, radius, spacing, typography } from "@autodeck/ui";
import { useAuth } from "../../hooks/useAuth";
import { useJobPeople } from "../../hooks/useJobPeople";
import { CanvasTitle } from "../../components/CanvasTitle";
import { CodeScanner, canScan } from "../../components/CodeScanner";
import { findCheckIn, readCheckInCode, type CheckInMatch } from "../../lib/check-in";
import { arrivesHere } from "../../lib/car-arrival";
import { markExpectedVisit, walkinFromVisit } from "../../lib/expected-visits";
import { STAGE_LABEL } from "../../lib/next-step";

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const day = (d: string) => (d === today() ? "Today" : new Date(`${d}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }));

export default function CheckInScreen() {
  const auth = useAuth();
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<CheckInMatch[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const tenantId = auth.status === "ready" ? auth.claims.tenantId : null;
  const people = useJobPeople((found ?? []).flatMap((m) => (m.kind === "job" ? [m.job] : [])), auth.status === "ready" ? auth.user.uid : null, tenantId);

  async function find(input: string) {
    const code = readCheckInCode(input);
    setFound(null);
    if (!code) { setError("That is not a check-in code. It looks like AD-7K2M-9XQP."); return; }
    if (auth.status !== "ready") return;
    const mine = ++seq.current;
    setText(code); setBusy(true); setError(null);
    try {
      const rows = await findCheckIn(auth.claims.tenantId, auth.claims.studioId ?? FIRST_STUDIO_ID, code, today());
      if (mine !== seq.current) return;
      setFound(rows);
      if (!rows.length) setError("No booking has this code. Check each letter, or find the customer by name or plate.");
    } catch {
      if (mine === seq.current) setError("Could not look up the code. Check your internet and try again.");
    } finally {
      if (mine === seq.current) setBusy(false);
    }
  }
  async function openVisit(m: Extract<CheckInMatch, { kind: "visit" }>) {
    setBusy(true); setError(null);
    try {
      router.push(walkinFromVisit(m.visit.status === "expected" ? await markExpectedVisit(m.visit, "arrived") : m.visit));
    } catch { setError("That was not saved. Try again."); }
    finally { setBusy(false); }
  }
  return (
    <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.xl, paddingBottom: 130, width: "100%", maxWidth: 640, alignSelf: "center", gap: spacing.lg }}>
      <CanvasTitle eyebrow="Customer shows a code" title="Check in" />
      <CodeScanner onCode={(t) => void find(t)} />
      <View>
        <TextInput label="Check-in code" autoCapitalize="characters" autoCorrect={false} value={text} maxLength={14} placeholder="AD-7K2M-9XQP" onChangeText={(v) => { seq.current++; setText(v); setError(null); setFound(null); setBusy(false); }} onSubmitEditing={() => void find(text)} />
        <Button label="Find booking" variant={canScan() ? "secondary" : "primary"} loading={busy} disabled={busy || !text.trim()} onPress={() => void find(text)} />
      </View>
      {error ? <Text accessibilityRole="alert" style={{ ...typography.body, color: colors.error }}>{error}</Text> : null}
      {found && found.length > 1 ? <Text style={{ ...typography.body, color: colors.textPrimary }}>More than one booking has this code. Check the name and plate.</Text> : null}
      {(found ?? []).map((m) => (
        <View key={m.kind === "job" ? m.job.id : m.visit.id} accessibilityRole="summary" style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm }}>
          <Text style={{ ...typography.heading, color: colors.textPrimary }}>{m.kind === "job" ? people.car(m.job) || "Car" : m.visit.vehicleLabel || "Car"}</Text>
          <Text style={{ ...typography.body, color: colors.textPrimary }}>{(m.kind === "job" ? people.customer(m.job) : m.visit.customerName) || "Customer"}</Text>
          <Text style={{ ...typography.body, color: colors.textMuted }}>{m.kind === "job" ? `${day(m.job.scheduledDate)} · ${STAGE_LABEL[m.job.status] ?? "Handed over"}` : `${day(m.visit.day)} · ${m.visit.lines.map((l) => l.name).join(", ")}`}</Text>
          {m.kind === "visit" ? <Button label="Car is here" loading={busy} disabled={busy} onPress={() => void openVisit(m)} />
            : arrivesHere(m.job) ? <Button label="Car is here" onPress={() => router.push(`/(tabs)/jobs/arrive/${m.job.id}`)} />
            : <Button label="Open job" onPress={() => router.push(`/(tabs)/jobs/${m.job.id}`)} />}
        </View>
      ))}
    </ScrollView>
  );
}
