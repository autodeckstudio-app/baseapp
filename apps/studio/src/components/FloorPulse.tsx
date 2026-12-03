// Today at a glance (owner brief): one bar showing where every car is in the job, and one ring per bay type
// showing how full wash, protection and garage are. Display only.
import { Platform, Text, View } from "react-native";
import { colors, spacing, typography } from "@autodeck/ui";
import type { KindLoad } from "../lib/floor-summary";
import type { JobKind } from "../lib/job-hero";

export const kindColor = (k: JobKind) => (k === "wash" ? colors.info : k === "protection" ? colors.accent : colors.textSecondary);

export function StagePipeline({ stages, cardStyle }: { stages: { key: string; label: string; count: number }[]; cardStyle: object }) {
  const total = stages.reduce((n, s) => n + s.count, 0);
  return (
    <View accessibilityLabel={`Cars by stage: ${stages.map((s) => `${s.label} ${s.count}`).join(", ")}`} style={{ ...cardStyle, borderRadius: 20, padding: spacing.lg, gap: spacing.md }}>
      <Text style={{ ...typography.caption, color: colors.textMuted, textTransform: "uppercase", letterSpacing: 1.2, fontWeight: "600" } as never}>Floor by stage</Text>
      <View style={{ flexDirection: "row", height: 10, borderRadius: 5, overflow: "hidden", backgroundColor: colors.divider, gap: total ? 2 : 0 }}>
        {stages.filter((s) => s.count > 0).map((s, i, shown) => (
          <View key={s.key} style={{ flex: s.count, backgroundColor: colors.accent, opacity: 0.35 + (0.65 * (i + 1)) / shown.length }} />
        ))}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        {stages.map((s) => (
          <View key={s.key} style={{ alignItems: "center", flex: 1 }}>
            <Text style={{ fontSize: 22, fontWeight: "700", color: s.count ? colors.textPrimary : colors.textMuted }}>{s.count}</Text>
            <Text numberOfLines={1} style={{ ...typography.caption, color: colors.textMuted }}>{s.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function Ring({ load }: { load: KindLoad }) {
  const size = 76;
  const tint = kindColor(load.kind);
  const pct = load.total ? Math.round((load.used / load.total) * 100) : 0;
  const ring =
    Platform.OS === "web"
      ? ({ backgroundImage: `conic-gradient(${tint} ${pct}%, ${colors.divider} ${pct}% 100%)` } as object)
      : { borderWidth: 6, borderColor: load.used ? tint : colors.divider };
  return (
    <View accessibilityLabel={`${load.label} bays: ${load.used} of ${load.total} in use`} style={{ alignItems: "center", gap: 6, flex: 1 }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", ...ring }}>
        <View style={{ width: size - 14, height: size - 14, borderRadius: (size - 14) / 2, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: 18, fontWeight: "700", color: colors.textPrimary }}>{load.used}/{load.total}</Text>
        </View>
      </View>
      <Text style={{ ...typography.captionMedium, color: colors.textPrimary }}>{load.label}</Text>
      <Text style={{ ...typography.caption, color: colors.textMuted }}>{load.total - load.used} free</Text>
    </View>
  );
}

export function BayRings({ loads, cardStyle }: { loads: KindLoad[]; cardStyle: object }) {
  if (loads.length === 0) return null;
  return (
    <View style={{ ...cardStyle, borderRadius: 20, padding: spacing.lg, gap: spacing.md }}>
      <Text style={{ ...typography.caption, color: colors.textMuted, textTransform: "uppercase", letterSpacing: 1.2, fontWeight: "600" } as never}>Bays in use</Text>
      <View style={{ flexDirection: "row", gap: spacing.sm }}>{loads.map((l) => <Ring key={l.kind} load={l} />)}</View>
    </View>
  );
}
