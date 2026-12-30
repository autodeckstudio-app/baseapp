import { lightReached } from "../lib/visit-stage";
import { carCut } from "./car-cut";
import { VisitScene } from "./VisitScene";
import { ActivityIndicator, View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { carLook, vehicleSnapshotLabel, type Booking, type ServiceJob } from "@autodeck/core";
import { Pane, Screen, T } from "./kit";
import { dryingStage, jobStage } from "./job-stage";

const CLOSED = ["CANCELLED", "EXPIRED", "COMPLETED"];

/** What the quick view says, worked out from the copy already on the phone. Pure, so it is tested without a screen. */
export function quickTrackView(booking: Booking, job: ServiceJob | null): { headline: string; line: string | null; live: boolean } {
  const closed = CLOSED.includes(booking.status);
  // A shared (grouped) visit has its own progress words, read live; do not guess them here.
  const stage = job && !job.visitId && !closed && job.status !== "CANCELLED" ? dryingStage(jobStage(job.status, false, booking.quoteStatus), job) : null;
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
      scene={({ bar, gutter }) => <VisitScene testID="quick-track" gutter={gutter} bar={bar} look={carLook(booking.vehicleSnapshot)} cut={carCut(booking.vehicleSnapshot ? { ...booking.vehicleSnapshot, photoUrl: null } : null)} picture={view.live ? "live" : "none"} title={view.headline} sub={view.line ?? carLine} reached={lightReached(job?.status ?? "")} step={view.live ? jobStage(job?.status ?? "")?.index ?? 0 : undefined} />}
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
