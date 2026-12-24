import { isNightPalette as nightMaterial } from "@autodeck/ui";
import { Platform as NightPlatform } from "react-native";
import { nightGroundStyle, floatCard } from "@autodeck/ui/theme";
import { CanvasBackdrop, CanvasTitle } from "../../components/CanvasTitle";
import { useState, useEffect } from "react";
import { View, Text, ScrollView, TouchableOpacity, Pressable } from "react-native";
import { Segmented } from "../../components/Segmented";
import { useRouter } from "expo-router";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { COLLECTIONS } from "@autodeck/database";
import { listenToJobsByDate, listenToStandby, getStudioConfig } from "../../lib/studio-service";
import { listenToPendingApprovalsForStudio, getActiveServices } from "../../lib/approval-service";
import { jobHoldsBay, visitTiming, hasTimingLabel } from "@autodeck/core";
import type { ServiceJob, StudioConfig, Bay, ApprovalRequest, Vehicle, Customer, BayType } from "@autodeck/core";
import { colors, spacing, radius, typography, Button, StatusBadge, ErrorState, jobStatusLabel } from "@autodeck/ui";
import { useMinuteNow } from "@autodeck/ui/clock";
import { useAuth } from "../../hooks/useAuth";
import { bayOccupancy } from "../../lib/bay-holders";
import { jobTimeProgress } from "../../lib/job-hero";
import { useFloorScope } from "../../hooks/useFloorScope";
import { FloorScopeSwitch } from "../../components/FloorScopeSwitch";
import { floor as board } from "@autodeck/ui/tokens";
import { L, translate } from "../../lib/language";
import { STAGE_LABEL } from "../../lib/next-step";

const BAY_TYPE_LABELS: Record<BayType, string> = {
  wash: "Washing",
  protection: "Protection",
  general: "Garage",
};

const dayLabel = (d: string) => new Date(`${d}T12:00:00+05:30`).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });

const todayIST = (plusDays = 0): string => new Date(Date.now() + plusDays * 864e5).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const glassCard = () => ({ backgroundColor: colors.surface, ...(NightPlatform.OS === "web" ? floatCard(nightMaterial) : {}) });


export default function BayBoardScreen() {
  // Re-check bay occupancy every minute: a no-show frees its bay when the slot end passes.
  const tickNow = useMinuteNow();
  const auth = useAuth();
  const router = useRouter();
  const floor = useFloorScope();
  const [config, setConfig] = useState<StudioConfig | null>(null);
  const [jobs, setJobs] = useState<ServiceJob[]>([]);
  const [parked, setParked] = useState<ServiceJob[]>([]);
  // Today shows who is in each bay now; Tomorrow shows what is booked into each bay.
  const [tomorrow, setTomorrow] = useState(false);
  const [pendingApprovals, setPendingApprovals] = useState<ApprovalRequest[]>([]);
  const [serviceNames, setServiceNames] = useState<Record<string, string>>({});
  const [vehicleLabels, setVehicleLabels] = useState<Record<string, string>>({});
  const [customerNames, setCustomerNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [jobsReady, setJobsReady] = useState(false);
  const [approvalsReady, setApprovalsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const studioId = auth.status === "ready" ? auth.claims.studioId : null;

  useEffect(() => {
    if (!studioId) return;
    setLoading(true); setError(null);
    void getStudioConfig(studioId).then((c) => {
      setConfig(c);
      setLoading(false);
    }).catch((err: Error) => { setError(err.message); setLoading(false); });
  }, [studioId, attempt]);

  useEffect(() => {
    if (auth.status !== "ready" || !studioId) return undefined;
    setJobsReady(false);
    const stopJobs = listenToJobsByDate(auth.claims.tenantId, studioId, todayIST(tomorrow ? 1 : 0), data => { setJobs(data); setJobsReady(true); }, err => setError(err.message));
    const stopParked = listenToStandby(auth.claims.tenantId, studioId, setParked, err => setError(err.message));
    return () => { stopJobs(); stopParked(); };
  }, [auth.status, studioId, attempt, tomorrow]);

  useEffect(() => {
    if (auth.status !== "ready" || !studioId) return undefined;
    setApprovalsReady(false);
    return listenToPendingApprovalsForStudio(auth.claims.tenantId, studioId, data => { setPendingApprovals(data); setApprovalsReady(true); }, err => setError(err.message));
  }, [auth.status, studioId, attempt]);

  useEffect(() => {
    void getActiveServices({catalogueOnly:false}).then((services) => {
      const map: Record<string, string> = {};
      for (const s of services) map[s.id] = s.name;
      setServiceNames(map);
    }).catch(() => undefined);
  }, []);

  // Lazily resolve vehicle/customer display labels for whichever jobs are
  // currently occupying a bay — small dataset (today's active jobs only).
  useEffect(() => {
    const occupying = [...jobs, ...parked];
    const missingVehicleIds = [...new Set(occupying.map((j) => j.vehicleId))].filter((id) => !(id in vehicleLabels));
    const missingCustomerIds = [...new Set(occupying.map((j) => j.customerId))].filter(
      (id) => !(id in customerNames),
    );
    if (missingVehicleIds.length === 0 && missingCustomerIds.length === 0) return;

    void Promise.all([
      Promise.all(
        missingVehicleIds.map(async (id) => {
          const snap = await getDoc(doc(db, COLLECTIONS.vehicles(), id));
          if (!snap.exists()) return [id, "Vehicle"] as const;
          const v = snap.data() as Vehicle;
          return [id, `${v.make} ${v.model}`] as const;
        }),
      ),
      Promise.all(
        missingCustomerIds.map(async (id) => {
          const snap = await getDoc(doc(db, COLLECTIONS.customers(), id));
          if (!snap.exists()) return [id, "Customer"] as const;
          const c = snap.data() as Customer;
          return [id, c.name] as const;
        }),
      ),
    ]).then(([vehiclePairs, customerPairs]) => {
      if (vehiclePairs.length > 0) setVehicleLabels((prev) => ({ ...prev, ...Object.fromEntries(vehiclePairs) }));
      if (customerPairs.length > 0) setCustomerNames((prev) => ({ ...prev, ...Object.fromEntries(customerPairs) }));
    }).catch((err: Error) => setError(err.message));
  }, [jobs, parked]);

  if (error) return <ErrorState title="Bay board unavailable" message={error} onRetry={() => setAttempt(n => n + 1)} />;
  // QA brief S2: the board's shape shows at once while the floor loads, instead of a spinner.
  if (loading || !jobsReady || !approvalsReady) return (
    <View style={{ flex: 1 }} accessibilityLabel="Loading bays and current work" accessibilityRole="progressbar">
      <CanvasBackdrop />
      <View style={{ padding: spacing.lg, paddingTop: spacing.xl, width: "100%", maxWidth: 1040, alignSelf: "center", gap: spacing.sm }}>
        <View style={{ marginBottom: spacing.lg }}><CanvasTitle eyebrow="Studio floor" title="Bays" /></View>
        {[0.35, 1, 1, 0.35, 1, 1, 1].map((w, i) => <View key={i} style={{ ...glassCard(), borderRadius: w < 1 ? 8 : radius.lg, height: w < 1 ? 22 : 76, width: `${w * 100}%`, opacity: 0.6, marginTop: w < 1 && i ? spacing.lg : 0 }} />)}
      </View>
    </View>
  );
  if (!config) return <ErrorState title="Studio not configured" message="The studio configuration is missing. Ask the owner to set up bays." onRetry={() => setAttempt(n => n + 1)} />;

  const groups = new Map<BayType, Bay[]>();
  // Studio or garage staff see their own bays first; "All" shows the whole floor.
  for (const bay of config.bays.filter((b) => !floor.types || floor.types.includes(b.bayType))) {
    const list = groups.get(bay.bayType) ?? [];
    list.push(bay);
    groups.set(bay.bayType, list);
  }

  return (
    <View style={{ flex: 1 }}>
      <CanvasBackdrop />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.xl, paddingBottom: 130, width: "100%", maxWidth: 1040, alignSelf: "center" }}>
        <View style={{ marginBottom: spacing.lg }}><CanvasTitle eyebrow="Studio floor" title="Bays" /></View>
        {floor.team && floor.team !== "both" ? <View style={{ marginBottom: spacing.lg }}><FloorScopeSwitch team={floor.team} showAll={floor.showAll} onChange={floor.setShowAll} /></View> : null}
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.lg, gap: spacing.sm }}>
          <Segmented label="Day" value={tomorrow ? "tomorrow" : "today"} options={[{ id: "today", label: "Today" }, { id: "tomorrow", label: "Tomorrow" }]} onChange={(v) => setTomorrow(v === "tomorrow")} />
          <Button label="New car" size="md" onPress={() => router.push("/(tabs)/walkin")} />
        </View>
        {/* Parking: cars that are here but not in a bay yet. */}
        <View style={{ marginBottom: spacing.xl }}>
          <Text style={sectionTitle}>Parking · {parked.length} {parked.length === 1 ? "car" : "cars"}</Text>
          {parked.length ? parked.map((j) => (
            <TouchableOpacity key={j.id} onPress={() => router.push(`/(tabs)/jobs/${j.id}`)} style={{ ...glassCard(), borderRadius: radius.lg, padding: spacing.md, marginBottom: spacing.sm }}>
              <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }} numberOfLines={1}>{vehicleLabels[j.vehicleId] ?? "…"} · {customerNames[j.customerId] ?? "…"}</Text>
              <Text style={{ ...typography.caption, color: colors.textMuted }} numberOfLines={1}>{serviceNames[j.serviceId] ?? "Service"} · waiting for a bay</Text>
            </TouchableOpacity>
          )) : <Text style={{ ...typography.caption, color: colors.textMuted }}>No car is parked and waiting.</Text>}
        </View>

        {[...groups.entries()].map(([bayType, bays]) => (
          <View key={bayType} style={{ marginBottom: spacing.xl }}>
            <Text style={sectionTitle}>
              {BAY_TYPE_LABELS[bayType] ?? bayType} · {tomorrow ? `${bays.filter((b) => b.active && jobs.some((j) => j.bayId === b.id && jobHoldsBay(j, Date.parse(j.scheduledAt)))).length} of ${bays.filter((b) => b.active).length} booked` : `${bays.filter((b) => b.active && bayOccupancy(jobs, b.id, tickNow).jobs.length > 0).length} of ${bays.filter((b) => b.active).length} in use`}
            </Text>
            {bays.map((bay) => {
              const occupancy = bayOccupancy(jobs, bay.id, tickNow);
              const job = occupancy.jobs[0];

              if (!bay.active) return null; // listed once below the section instead of as a card
              if (tomorrow) {
                const booked = jobs.filter((j) => j.bayId === bay.id && jobHoldsBay(j, Date.parse(j.scheduledAt)));
                return (
                  <View key={bay.id} style={{ ...glassCard(), borderRadius: radius.lg, padding: spacing.md, marginBottom: spacing.sm, gap: 2 }}>
                    <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>{bay.name}</Text>
                    <Text style={{ ...typography.caption, color: colors.textMuted }}>{booked.length ? booked.map((j) => `${vehicleLabels[j.vehicleId] ?? "…"} · ${serviceNames[j.serviceId] ?? "Service"}`).join("\n") : "Nothing booked"}</Text>
                  </View>
                );
              }
              if (!job) {
                return (
                  <TouchableOpacity
                    key={bay.id}
                    onPress={() => router.push({ pathname: "/(tabs)/walkin", params: { bayId: bay.id } })}
                    style={{
                      ...glassCard(),
                      borderRadius: radius.lg,
                      paddingHorizontal: spacing.md,
                      minHeight: 52,
                      marginBottom: spacing.sm,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: spacing.sm,
                    }}
                    accessibilityLabel={`${bay.name} is free. Start a walk-in here`}
                  >
                    <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>{bay.name}</Text>
                    <Text style={{ ...typography.caption, color: colors.textMuted }}><L>Free</L></Text>
                  </TouchableOpacity>
                );
              }

              return (
                <View key={bay.id} style={occupancy.conflict ? { marginBottom: spacing.sm, borderRadius: 28, borderWidth: 2, borderColor: colors.border, padding: spacing.xs } : undefined}>
                  {occupancy.conflict && (
                    <View style={{ paddingHorizontal: spacing.sm, paddingTop: spacing.xs, paddingBottom: spacing.sm }}>
                      <StatusBadge label={`${occupancy.jobs.length} jobs in this bay`} tone="warning" />
                      <Text style={{ ...typography.caption, color: colors.textSecondary, marginTop: spacing.xxs }}>
                        More than one job is marked as in this bay. Open each job to check. Nothing was changed automatically.
                      </Text>
                    </View>
                  )}
                  {occupancy.jobs.map((j) => {
                    const hasPendingApproval = pendingApprovals.some((a) => a.jobId === j.id);
                    const time = jobTimeProgress(j, tickNow);
                    return (
                      <TouchableOpacity
                        key={j.id}
                        onPress={() => router.push(`/(tabs)/jobs/${j.id}`)}
                        style={{ ...glassCard(), borderRadius: 28, padding: spacing.md, marginBottom: occupancy.conflict ? spacing.xs : spacing.sm }}
                      >
                        {/* One status, one line each for car and work, then the clock. No stacked badges. */}
                        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.sm }}>
                          <Text style={{ ...typography.bodyMedium, color: colors.textPrimary, flex: 1 }} numberOfLines={1}>{bay.name}</Text>
                          <Text numberOfLines={1} style={{ flexShrink: 0, maxWidth: "55%", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: "hidden", fontSize: 12, fontWeight: "600", backgroundColor: bay.bayType === "general" ? board.garageTagBg : board.studioTagBg, color: bay.bayType === "general" ? board.garageTagInk : board.studioTagInk }}>{j.status === "CANCELLED" ? "Cancelled · car still here" : translate(STAGE_LABEL[j.status] ?? jobStatusLabel(j.status))}</Text>
                        </View>
                        <Text style={{ ...typography.body, color: colors.textPrimary, marginTop: spacing.xxs }} numberOfLines={1}>
                          {vehicleLabels[j.vehicleId] ?? "…"} · {customerNames[j.customerId] ?? "…"}
                        </Text>
                        <Text style={{ ...typography.caption, color: colors.textMuted, marginTop: 2 }} numberOfLines={1}>
                          {[
                            serviceNames[j.serviceId] ?? "Service",
                            j.isWalkIn ? "Walk-in" : null,
                            j.scheduledDate !== todayIST() ? `since ${dayLabel(j.scheduledDate)}` : null,
                            j.scheduledDate !== j.estimatedEndDate ? `until ${dayLabel(j.estimatedEndDate)}` : null,
                            occupancy.conflict ? `slot ${new Date(j.scheduledAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}` : null,
                          ].filter(Boolean).join(" · ")}
                        </Text>
                        {/* Time used against the estimate; red once it runs over. Ready cars show their pickup note instead. */}
                        {time ? (
                          <View style={{ marginTop: spacing.sm, gap: 4 }}>
                            <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.divider, overflow: "hidden" }}>
                              <View style={{ width: `${Math.round(time.fraction * 100)}%`, height: 6, backgroundColor: time.overdue ? colors.error : bay.bayType === "general" ? board.garage : board.studio }} />
                            </View>
                          </View>
                        ) : null}
                        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.sm, marginTop: time ? 4 : spacing.xs }}>
                          <Text style={{ ...typography.caption, color: time?.overdue ? colors.error : colors.textMuted, flex: 1 }} numberOfLines={1}>
                            {time ? time.label : hasTimingLabel(visitTiming(j, tickNow)) ? visitTiming(j, tickNow).label : ""}
                          </Text>
                          {hasPendingApproval ? <StatusBadge label="Approval pending" tone="warning" /> : j.paymentStatus === "paid" ? <Text style={{ ...typography.caption, color: colors.success }}><L>Paid</L></Text> : <Text style={{ ...typography.caption, color: colors.textMuted }}><L>Unpaid</L></Text>}
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              );
            })}
            {bays.some((b) => !b.active) ? (
              <Text style={{ ...typography.caption, color: colors.textMuted }}>Switched off: {bays.filter((b) => !b.active).map((b) => b.name).join(", ")}</Text>
            ) : null}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const sectionTitle = { ...typography.title, color: colors.textPrimary, marginBottom: spacing.sm } as const;
