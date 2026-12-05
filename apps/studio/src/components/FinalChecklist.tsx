// Final checks for the services on this job. Every tick saves to the job straight away (who and when), so staff can
// tick some, leave, and come back later. Missing checks warn before Mark ready; they never block it.
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { colors, spacing, typography } from "@autodeck/ui";
import type { FinalCheck, FinalCheckTicks } from "@autodeck/core";
import { saveJobFinalChecks } from "../lib/studio-service";

function whenLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export function FinalChecklist({ jobId, checks, saved, onMissing }: { jobId: string; checks: FinalCheck[]; saved: FinalCheckTicks | undefined; onMissing: (missing: number) => void }) {
  // Optimistic overrides while a save is in flight: true = ticked, false = unticked.
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inflight = useRef(0);
  const ticks = saved ?? {};
  const isTicked = (id: string) => (id in pending ? pending[id]! : Boolean(ticks[id]));
  const missing = checks.filter((c) => !isTicked(c.id)).length;
  useEffect(() => { onMissing(missing); }, [missing, onMissing]);

  async function toggle(id: string) {
    const next = !isTicked(id);
    setError(null);
    setPending((p) => ({ ...p, [id]: next }));
    inflight.current += 1;
    setBusy(true);
    try {
      await saveJobFinalChecks({ jobId, tick: next ? [id] : [], untick: next ? [] : [id] });
    } catch (e) {
      setError(e instanceof Error && e.message ? "Could not save that check. Try again." : "Could not save that check. Try again.");
    } finally {
      inflight.current -= 1;
      setPending((p) => { const { [id]: _drop, ...rest } = p; return rest; });
      if (inflight.current === 0) setBusy(false);
    }
  }

  if (checks.length === 0) return null;
  const done = checks.length - missing;
  return (
    <View accessibilityLabel="Final check" style={{ gap: spacing.xs, marginBottom: spacing.md }}>
      <Text style={{ ...typography.title, color: colors.textPrimary }}>Final check</Text>
      <Text style={{ ...typography.caption, color: colors.textSecondary }}>{done} of {checks.length} done. Ticks save as you go, so you can finish later.</Text>
      {checks.map((c) => {
        const on = isTicked(c.id);
        const tick = ticks[c.id];
        return (
          <Pressable key={c.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => void toggle(c.id)} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: on ? colors.textPrimary : colors.border, backgroundColor: on ? colors.divider : "transparent", alignItems: "center", justifyContent: "center" }}>
              {on ? <Text style={{ color: colors.textPrimary, fontWeight: "700" }}>✓</Text> : null}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ ...typography.body, color: colors.textPrimary }}>{c.label}</Text>
              {on && tick ? <Text style={{ ...typography.caption, color: colors.textMuted }}>{tick.byName}, {whenLabel(tick.at)}</Text> : null}
            </View>
          </Pressable>
        );
      })}
      {busy ? <Text style={{ ...typography.caption, color: colors.textMuted }}>Saving…</Text> : null}
      {error ? <Text accessibilityRole="alert" style={{ ...typography.caption, color: colors.textSecondary }}>{error}</Text> : null}
    </View>
  );
}
