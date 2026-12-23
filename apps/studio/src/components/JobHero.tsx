// Job page header (Studio board, Dec 2026): team tags, the car in big type, plate and customer, then one glass card
// with where the car stands, the five steps as a bar, and time left. Display only: the next-step button sits below it.
import { useLang } from "../lib/language";
import { Text, View } from "react-native";
import { colors, floor, isNightPalette, phoneFont, spacing, typography } from "@autodeck/ui";
import type { ServiceJob } from "@autodeck/core";
import { mayGoHomeUnpaid } from "@autodeck/core";
import { JOB_STAGES, KIND_LABEL, jobKind, jobStageIndex, jobTimeProgress } from "../lib/job-hero";
import { STAGE_LABEL } from "../lib/next-step";

const STAGE_HINT: Record<string, string> = {
  PENDING_VEHICLE: "Tap Car is here when the car arrives.",
  STANDBY: "Waiting for a free bay.",
  VEHICLE_RECEIVED: "Car is in the bay. Start when you begin.",
  IN_PROGRESS: "When the work is done, a senior checks every point.",
  QUALITY_CHECK: "Tick every point, then mark the car ready.",
  READY_FOR_DELIVERY: "The customer has been told. Take payment, then give the car back.",
  DELIVERED: "Car handed over.",
  CANCELLED: "This job was cancelled.",
};

function Tag({ label, garage, plain }: { label: string; garage?: boolean; plain?: boolean }) {
  return (
    <Text numberOfLines={1} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, overflow: "hidden", fontSize: 12, fontWeight: "600", backgroundColor: plain ? floor.track : garage ? floor.garageTagBg : floor.studioTagBg, color: plain ? colors.textSecondary : garage ? floor.garageTagInk : floor.studioTagInk }}>{label}</Text>
  );
}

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
  const garage = kind === "garage";
  const stage = jobStageIndex(job.status);
  const time = jobTimeProgress(job, props.now);
  const { t } = useLang();
  const hint = job.status === "READY_FOR_DELIVERY" && (job.paymentStatus === "paid" || mayGoHomeUnpaid(job)) ? "The customer has been told. Give the car back." : STAGE_HINT[job.status];
  const stateName = STAGE_LABEL[job.status] ?? (job.status === "DELIVERED" ? "Handed over" : job.status === "CANCELLED" ? "Cancelled" : job.status);
  // "Hyundai Creta · Asha Patel" arrives as one line: the car goes big, the customer joins the plate below it.
  const [car, ...rest] = props.vehicleLine.split(" · ");
  const sub = [props.registration, ...rest].filter(Boolean).join(" · ");
  const accent = garage ? floor.garage : floor.studio;
  return (
    <View accessibilityRole="summary" style={{ gap: 22, marginBottom: spacing.md }}>
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <Tag label={props.bayName} garage={garage} />
          {kind ? <Tag label={KIND_LABEL[kind]} plain /> : null}
          {props.isWalkIn ? <Tag label="Walk-in" plain /> : null}
        </View>
        <Text numberOfLines={2} style={{ fontSize: phoneFont(38, 32), lineHeight: phoneFont(40, 34), fontWeight: "700", letterSpacing: -1.2, color: colors.textPrimary }}>{car || props.registration}</Text>
        <Text numberOfLines={1} style={{ ...typography.body, fontSize: 15, color: colors.textMuted }}>{sub}</Text>
      </View>
      <View style={{ borderRadius: 26, padding: 20, gap: 14, backgroundColor: isNightPalette ? colors.surface : floor.card }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
          <Text numberOfLines={1} style={{ fontSize: 26, fontWeight: "700", letterSpacing: -0.8, color: colors.textPrimary, flexShrink: 1 }}>{t(stateName)}</Text>
          {stage >= 0 ? <Text style={{ ...typography.caption, fontSize: 13, color: colors.textMuted }}>{stage + 1} of {JOB_STAGES.length}</Text> : null}
        </View>
        {stage >= 0 ? (
          <View accessibilityLabel={`Step ${stage + 1} of ${JOB_STAGES.length}: ${stateName}`} style={{ flexDirection: "row", gap: 4 }}>
            {JOB_STAGES.map((s, i) => <View key={s} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i <= stage ? accent : colors.divider }} />)}
          </View>
        ) : null}
        <Text style={{ ...typography.body, fontSize: 14, color: colors.textSecondary }}>{props.serviceName ?? "Loading service…"}</Text>
        {hint ? <Text style={{ ...typography.caption, fontSize: 13, color: colors.textMuted }}>{hint}</Text> : null}
        {time ? <Text style={{ ...typography.captionMedium, fontSize: 13, color: time.overdue ? colors.error : colors.textSecondary }}>{time.label}</Text> : null}
        <Text style={{ ...typography.caption, fontSize: 13, color: props.paid ? colors.success : colors.textMuted }}>Payment: {props.paymentLabel}</Text>
      </View>
    </View>
  );
}
