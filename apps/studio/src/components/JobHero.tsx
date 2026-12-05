// Job card header (owner brief, 2 Dec 2026): who and what at a glance, the five stages as a bar, time used against
// the estimate, and one payment line. Wash, protection and garage each carry their own accent so the floor can tell
// them apart at a distance. Display only: every action stays on the job screen.
import { Text, View } from "react-native";
import { colors, radius, spacing, typography } from "@autodeck/ui";
import { JOB_STATUS_LABEL, type ServiceJob } from "@autodeck/core";
import { JOB_STAGES, KIND_LABEL, STAGE_SHORT, jobKind, jobStageIndex, jobTimeProgress, type JobKind } from "../lib/job-hero";

const kindColor = (k: JobKind | null) => (k === "wash" ? colors.accent : k === "protection" ? colors.accent : k === "garage" ? colors.textSecondary : colors.border);


export function JobHero(props: {
  job: ServiceJob;
  bayType: string | null;
  registration: string;
  vehicleLine: string;
  serviceName: string | null;
  bayName: string;
  paymentLabel: string;
  paid: boolean;
  isWalkIn: boolean;
  now: number;
}) {
  const { job } = props;
  const kind = jobKind(props.bayType);
  const accent = kindColor(kind);
  const stage = jobStageIndex(job.status);
  const time = jobTimeProgress(job, props.now);
  const stateName = JOB_STATUS_LABEL[job.status] ?? job.status;
  return (
    <View accessibilityRole="summary" style={{ borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: "hidden", marginBottom: spacing.lg }}>
      <View style={{ height: 4, backgroundColor: accent }} />
      <View style={{ padding: spacing.lg, gap: spacing.md }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: spacing.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ ...typography.caption, color: accent, fontWeight: "600", letterSpacing: 0.6, textTransform: "uppercase" }}>{kind ? KIND_LABEL[kind] : "Service"}{props.isWalkIn ? " · Walk-in" : ""}</Text>
            <Text style={{ ...typography.title, color: colors.textPrimary, letterSpacing: 1 }}>{props.registration}</Text>
            <Text style={{ ...typography.body, color: colors.textMuted }} numberOfLines={1}>{props.vehicleLine}</Text>
          </View>
          <View style={{ paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.full, backgroundColor: colors.surfaceSunken }}>
            <Text style={{ ...typography.captionMedium, color: colors.textPrimary }}>{stateName}</Text>
          </View>
        </View>

        <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }} numberOfLines={2}>{props.serviceName ?? "Loading service…"}</Text>

        {stage >= 0 ? (
          <View accessibilityLabel={`Stage ${stage + 1} of 5: ${stateName}`} style={{ flexDirection: "row", gap: 4 }}>
            {JOB_STAGES.map((s, i) => (
              <View key={s} style={{ flex: 1, gap: 6 }}>
                <View style={{ height: 6, borderRadius: 3, backgroundColor: i <= stage ? accent : colors.divider }} />
                <Text style={{ ...typography.caption, color: i === stage ? colors.textPrimary : colors.textMuted, fontWeight: i === stage ? "600" : "400" }} numberOfLines={1}>{STAGE_SHORT[s]}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {time ? (
          <View style={{ gap: 6 }}>
            <View style={{ height: 4, borderRadius: 2, backgroundColor: colors.divider, overflow: "hidden" }}>
              <View style={{ width: `${Math.round(time.fraction * 100)}%`, height: 4, backgroundColor: time.overdue ? colors.error : colors.textSecondary }} />
            </View>
            <Text style={{ ...typography.caption, color: time.overdue ? colors.error : colors.textMuted }}>{time.label}</Text>
          </View>
        ) : null}

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          <Chip label="Bay" value={props.bayName} />
          <Chip label="Payment" value={props.paymentLabel} tone={props.paid ? "good" : undefined} />
        </View>
      </View>
    </View>
  );
}

function Chip({ label, value, tone }: { label: string; value: string; tone?: "good" | undefined }) {
  return (
    <View style={{ flexDirection: "row", gap: 6, alignItems: "center", paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.full, backgroundColor: tone === "good" ? colors.successMuted : colors.surfaceSunken }}>
      <Text style={{ ...typography.caption, color: colors.textMuted }}>{label}</Text>
      <Text style={{ ...typography.captionMedium, color: tone === "good" ? colors.success : colors.textPrimary }}>{value}</Text>
    </View>
  );
}
