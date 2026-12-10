import { jobStatusLabel as coreJobStatusLabel, vehicleSnapshotLabel } from "@autodeck/core";
import { View, Text, Platform } from "react-native";
import type { ViewStyle } from "react-native";
import { floatCard } from "../theme/float.js";
import { isNightPalette } from "../tokens/colors.js";
import { visitTiming, hasTimingLabel } from "@autodeck/core";
import { useMinuteNow } from "../clock/useMinuteNow.js";
import type { ServiceJob } from "@autodeck/core";
import { colors } from "../tokens/colors.js";
import { spacing } from "../tokens/spacing.js";
import { typography } from "../tokens/typography.js";
import { Card } from "./Card.js";
import { StatusBadge, statusTone } from "./StatusBadge.js";
import { formatTime } from "../format.js";
import { shortDate } from "./shortDate";

// One name per job state, shared with Admin, Studio and the Customer app (JOB_STATUS_LABEL in @autodeck/core).

export function jobStatusLabel(status: string): string {
  return coreJobStatusLabel(status) ?? status;
}

export interface JobCardProps {
  bayName?: string | undefined;
  serviceName?: string | undefined;
  // Who and what: shown first so staff can tell cars apart at a glance.
  carName?: string | undefined;
  customerName?: string | undefined;
  job: ServiceJob;
  onPress?: () => void;
  // The date this card is being shown under (e.g. the Calendar's selected
  // day) - when it differs from job.scheduledDate, the job started on an
  // earlier day and is still running (a multi-day service), so the card
  // shows "started {date}" instead of a same-day start time.
  viewDate?: string;
  // The booking's quote state when the screen knows it. An unapproved quote shows "Quote pending", never late (QA-10).
  quoteStatus?: "requested" | "quoted" | "approved" | "declined" | null | undefined;
}

const row = { flexDirection: "row" as const, justifyContent: "space-between" as const, alignItems: "center" as const, gap: spacing.sm };

/** Dense job summary for the studio app's Today's Jobs / Calendar lists. */
export function JobCard({ job, onPress, viewDate, quoteStatus, bayName, serviceName: serviceNameProp, carName: carNameProp, customerName }: JobCardProps) {
  // Fall back to what the job itself carries, so a card never reads just "Car".
  const serviceName = serviceNameProp ?? job.lines?.[0]?.name;
  const carName = carNameProp ?? (vehicleSnapshotLabel(job.vehicleSnapshot) || undefined);
  const isMultiDay = job.scheduledDate !== job.estimatedEndDate;
  const isOngoingFromEarlierDay = viewDate !== undefined && viewDate !== job.scheduledDate;
  // Where the visit stands against its planned time. Display only; an unarrived or overrunning job stays listed.
  const timing = visitTiming({ ...job, quoteStatus }, useMinuteNow());

  return (
    <Card onPress={onPress} padding="md" flat style={Platform.OS === "web" ? (floatCard(isNightPalette) as unknown as ViewStyle) : undefined}>
      {/* Car and status on top, then what and when, then where and how late: label left, value right, no empty lines. */}
      <View style={row}>
        <Text style={{ ...typography.title, color: colors.textPrimary, flex: 1 }} numberOfLines={1}>{carName ?? serviceName ?? "Car"}</Text>
        <StatusBadge label={jobStatusLabel(job.status)} tone={statusTone(job.status)} />
      </View>
      <View style={[row, { marginTop: 4 }]}>
        <Text style={{ ...typography.caption, color: colors.textSecondary, flex: 1 }} numberOfLines={1}>
          {[carName ? serviceName : null, customerName, job.isWalkIn ? "Walk-in" : null].filter(Boolean).join(" · ")}
        </Text>
        <Text style={{ ...typography.captionMedium, color: colors.textPrimary }}>
          {job.status === "STANDBY" ? `Waiting since ${formatTime(job.standbyArrivedAt ?? job.createdAt)}` : isOngoingFromEarlierDay ? `Started ${shortDate(job.scheduledDate)}` : formatTime(job.scheduledAt)}
        </Text>
      </View>
      <View style={[row, { marginTop: 2 }]}>
        <Text style={{ ...typography.caption, color: colors.textMuted, flex: 1 }} numberOfLines={1}>
          {[job.status === "STANDBY" ? "No bay reserved" : bayName ?? "Bay", isMultiDay ? `until ${shortDate(job.estimatedEndDate)}` : null].filter(Boolean).join(" · ")}
        </Text>
        {hasTimingLabel(timing) && job.status !== "STANDBY" ? (
          <Text style={{ ...typography.captionMedium, color: timing.tone === "error" ? colors.error : timing.tone === "warning" ? colors.warning : colors.textMuted }} numberOfLines={1}>
            {timing.label}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}
