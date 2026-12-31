// Final checks for the services on this job. Every tick saves to the job straight away (who and when), so staff can
// tick some, leave, and come back later. Missing checks warn before Mark ready; they never block it.
import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { colors, spacing, typography } from "@autodeck/ui";
import { panel, TickRow } from "./floor-kit";
import type { FinalCheck, FinalCheckTicks } from "@autodeck/core";
import type { OnItsWay } from "../lib/on-its-way";
import { saveJobFinalChecks } from "../lib/studio-service";

function whenLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export function FinalChecklist({ jobId, checks, saved, way, onMissing }: { jobId: string; checks: FinalCheck[]; saved: FinalCheckTicks | undefined; way: OnItsWay; onMissing: (missing: number) => void }) {
  // What was tapped here, until the live record says the same. Dropping it when the save ends made a tick blink off for
  // a moment, and "Car is ready" tapped just then did nothing.
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inflight = useRef(0);
  const ticks = saved ?? {};
  useEffect(() => {
    setPending((p) => {
      const left = Object.entries(p).filter(([id, on]) => on !== Boolean(saved?.[id]));
      return left.length === Object.keys(p).length ? p : Object.fromEntries(left);
    });
  }, [saved]);
  const isTicked = (id: string) => (id in pending ? pending[id]! : Boolean(ticks[id]));
  const missing = checks.filter((c) => !isTicked(c.id)).length;
  useEffect(() => { onMissing(missing); }, [missing, onMissing]);

  async function toggle(id: string) {
    const next = !isTicked(id);
    setError(null);
    setPending((p) => ({ ...p, [id]: next }));
    inflight.current += 1;
    setBusy(true);
    const version = await way.add(saveJobFinalChecks({ jobId, tick: next ? [id] : [], untick: next ? [] : [id] }).catch(() => null));
    if (version === null) {
      setError("Could not save that check. Try again.");
      setPending((p) => { const { [id]: _drop, ...rest } = p; return rest; });
    }
    inflight.current -= 1;
    if (inflight.current === 0) setBusy(false);
  }

  if (checks.length === 0) return null;
  return (
    <View accessibilityLabel="Final check" style={{ gap: spacing.xs }}>
      <View style={{ ...panel, paddingHorizontal: 16 }}>
      {checks.map((c, i) => {
        const on = isTicked(c.id), tick = ticks[c.id];
        return <TickRow key={c.id} first={i === 0} on={on} label={c.label} sub={on && tick ? `${tick.byName}, ${whenLabel(tick.at)}` : undefined} onPress={() => void toggle(c.id)} />;
      })}
      </View>
      {busy ? <Text style={{ ...typography.caption, color: colors.textMuted }}>Saving…</Text> : null}
      {error ? <Text accessibilityRole="alert" style={{ ...typography.caption, color: colors.textSecondary }}>{error}</Text> : null}
    </View>
  );
}
