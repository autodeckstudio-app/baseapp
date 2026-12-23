import { ActivityIndicator, View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { vehicleSnapshotLabel, type Booking, type ServiceJob } from "@autodeck/core";
import { Kicker, Pane, Screen, T } from "./kit";
import { jobStage } from "./job-stage";

const CLOSED = ["CANCELLED", "EXPIRED", "COMPLETED"];

/** What the quick view says, worked out from the copy already on the phone. Pure, so it is tested without a screen. */
export function quickTrackView(booking: Booking, job: ServiceJob | null): { headline: string; line: string | null; live: boolean } {
  const closed = CLOSED.includes(booking.status);
  // A shared (grouped) visit has its own progress words, read live; do not guess them here.
  const stage = job && !job.visitId && !closed && job.status !== "CANCELLED" ? jobStage(job.status, false, booking.quoteStatus) : null;
  if (stage) return { headline: stage.headline, line: stage.line, live: true };
  return { headline: "Your visit", line: null, live: false };
}

/**
 * Track opens here first. The stage comes from data Home or Bookings already
 * loaded, so the customer sees where the car is at once. Nothing here can be
 * tapped to pay, cancel or approve: those wait for the live page, which
 * replaces this view as soon as the fresh reads arrive.
 */
export function QuickTrack({ booking, job, onBack }: { booking: Booking; job: ServiceJob | null; onBack?: (() => void) | undefined }) {
  const { colors } = useExperienceTheme();
  const view = quickTrackView(booking, job);
  const carLine = vehicleSnapshotLabel(booking.vehicleSnapshot) || "Your car";
  return (
    <Screen
      onBack={onBack}
      header={
        view.live ? (
          <View testID="quick-track" style={{ alignItems: "center", gap: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: colors.surface }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent }} />
              <T role="caption" style={{ fontWeight: "600" }}>{carLine}</T>
            </View>
            <T role="title" style={{ fontSize: 26, lineHeight: 35, fontWeight: "800", letterSpacing: -1.2, textAlign: "center" }}>{view.headline}</T>
            {view.line ? <T role="body" tone="secondary" style={{ textAlign: "center" }}>{view.line}</T> : null}
          </View>
        ) : (
          <View testID="quick-track" style={{ gap: 8 }}>
            <Kicker>{view.headline}</Kicker>
            <T role="title">{carLine}</T>
          </View>
        )
      }
    >
      <Pane pad="gap">
        <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <ActivityIndicator size="small" color={colors.textSecondary} />
          <T role="caption" tone="secondary">Getting the latest from the studio…</T>
        </View>
      </Pane>
    </Screen>
  );
}
