import { isNightPalette as nightMaterial } from "@autodeck/ui";
import { Platform as NightPlatform } from "react-native";
import { nightGroundStyle, nightSurfaceStyle } from "@autodeck/ui/theme";
import { useEffect, useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, TextInput as RNTextInput } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { listenToInspection, finalizeInspection, inspectionLoadMessage } from "../../../../lib/inspection-service";
import type { Inspection, InspectionArea, InspectionRating } from "@autodeck/core";
import { colors, spacing, radius, typography, Button, StatusBadge, LoadingState, ErrorState } from "@autodeck/ui";
import { INSPECTION_PHOTOS_ENABLED } from "../../../../lib/backend-features";
import { useOnline } from "@autodeck/ui/native";
import { useCheckUps } from "../../../../hooks/useCheckUps";
import { withEdit, type CheckUpEdit } from "../../../../lib/check-up-outbox";
import { InspectionPhotos } from "../../../../components/InspectionPhotos";

const AREA_LABELS: Record<InspectionArea, string> = {
  exterior: "Exterior",
  glass: "Glass",
  interior: "Interior",
  service_specific: "Service-Specific",
};

const RATINGS: { value: InspectionRating; label: string }[] = [
  { value: "good", label: "Good" },
  { value: "fair", label: "Fair" },
  { value: "poor", label: "Poor" },
  { value: "not_applicable", label: "N/A" },
];

const RATING_COLOR: Record<InspectionRating, string> = {
  good: colors.success,
  fair: colors.warning,
  poor: colors.error,
  not_applicable: colors.textMuted,
};

export default function InspectionScreen() {
  const { jobId, car } = useLocalSearchParams<{ jobId: string; car?: string }>();
  const router = useRouter();
  const box = useCheckUps();
  const online = useOnline();
  const [live, setLive] = useState<Inspection | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [overallNotes, setOverallNotes] = useState("");
  const [, setNotesInitialized] = useState(false);
  const [retryTick,setRetryTick] = useState(0);
  const [confirming,setConfirming] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [notKept, setNotKept] = useState(false);

  useEffect(() => {
    setError(null);
    if (!jobId) {setLive(null);return undefined;}
    return listenToInspection(
      jobId,
      (i) => { setError(null); setLive(i); if (i) void box?.remember(i, car ?? "").catch(() => undefined); },
      (err) => setError(inspectionLoadMessage(err as { code?: string; message?: string })),
    );
  }, [jobId,retryTick,box,car]);

  // The last version this phone saw (every server update refreshes it), with unsent changes on top.
  const held = jobId ? box?.view(jobId) : undefined;
  const source = held?.saved?.seen ?? live;
  const inspection = source && held?.saved ? withEdit(source, held.saved.edit) : source;
  const readOnly = inspection?.status === "finalized";
  const savedNotes = inspection ? inspection.overallNotes ?? "" : null;
  useEffect(() => {
    if (savedNotes === null) return;
    setNotesInitialized((already) => { if (!already) setOverallNotes(savedNotes); return true; });
  }, [savedNotes]);

  function keep(edit: CheckUpEdit) {
    if (!jobId || !box || readOnly) return;
    setNotKept(false);
    // A full phone is the one case where a change is not safe, so it is said out loud.
    box.save(jobId, edit).catch(() => setNotKept(true));
  }

  async function confirmFinalize() {
    if(!jobId || finalizing || readOnly) return;
    setFinalizing(true);
    try{await finalizeInspection(jobId);setConfirming(false);}
    catch(err){setError(err instanceof Error?err.message:"Could not finalize inspection.");}
    finally{setFinalizing(false);}
  }
  function handleFinalize(){setConfirming(true);}

  if (error && !inspection) return <ErrorState message={error} onRetry={()=>setRetryTick(n=>n+1)} />;
  if (inspection === undefined) return <LoadingState />;
  if (inspection === null) return <ErrorState title="Inspection not found" />;

  const areas: InspectionArea[] = ["exterior", "glass", "interior", "service_specific"];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: "transparent" }} contentContainerStyle={{ padding: spacing.lg, paddingBottom: 130,width:"100%",maxWidth: 1040,alignSelf:"center" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.lg }}>
        <Text style={{ ...typography.heading, color: colors.textPrimary }}>Inspection</Text>
        <StatusBadge label={readOnly ? "Finalized" : "In Progress"} tone={readOnly ? "success" : "accent"} />
      </View>

      {error || notKept || held?.waiting || !online ? (
        <View accessibilityLiveRegion="polite" style={{ gap: spacing.sm, padding: spacing.md, marginBottom: spacing.lg, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: held?.saved?.refused || notKept ? colors.error : colors.border }}>
          <Text style={{ ...typography.bodyMedium, color: held?.saved?.refused || notKept ? colors.error : colors.textPrimary }}>
            {notKept ? "This phone is full, so the last change was not kept. Free some space and enter it again."
              : held?.saved?.refused ? "These changes were not accepted"
              : held?.sending ? "Sending your changes"
              : held?.waiting ? "Saved on this phone. It sends by itself when there is internet."
              : !online ? "No internet. Carry on: everything is saved on this phone."
              : error}
          </Text>
          {held?.saved?.refused ? <>
            <Text style={{ ...typography.caption, color: colors.textSecondary }}>{held.saved.refused}</Text>
            <Button label="Remove them from this phone" variant="secondary" size="md" fullWidth={false} onPress={() => { if (jobId) void box?.discard(jobId); }} />
          </> : null}
        </View>
      ) : null}

      {confirming?<View style={{gap:spacing.sm,padding:spacing.md,marginBottom:spacing.lg,backgroundColor:colors.surface,borderRadius:radius.lg}}><Text style={{color:colors.textPrimary}}>Finalize inspection? The checklist and notes cannot be edited afterward.</Text><Button label="Finalize inspection" loading={finalizing} onPress={()=>void confirmFinalize()}/><Button label="Keep editing" onPress={()=>setConfirming(false)} disabled={finalizing}/></View>:null}
      {areas.map((area) => {
        const items = inspection.checklist.filter((i) => i.area === area);
        if (items.length === 0) return null;
        return (
          <View key={area} style={{ marginBottom: spacing.lg }}>
            <Text style={sectionTitle}>{AREA_LABELS[area]}</Text>
            <View style={{ backgroundColor: colors.surface, ...(NightPlatform.OS === "web" && nightMaterial ? nightSurfaceStyle : {}), borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md }}>
              {items.map((item) => (
                <View key={item.key}>
                  <Text style={{ ...typography.bodyMedium, color: colors.textPrimary, marginBottom: spacing.xs }}>{item.label}</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginBottom: spacing.xs }}>
                    {RATINGS.map((r) => {
                      const selected = item.rating === r.value;
                      return (
                        <TouchableOpacity
                          key={r.value}
                          disabled={readOnly}
                          accessibilityRole="button"
                          accessibilityState={{ selected, disabled: readOnly }}
                          onPress={() => keep({ items: { [item.key]: { rating: r.value } } })}
                          style={{
                            paddingHorizontal: spacing.md,
                            paddingVertical: spacing.xs,
                            borderRadius: radius.md,
                            borderWidth: 1,
                            borderColor: selected ? RATING_COLOR[r.value] : colors.border,
                            backgroundColor: selected ? RATING_COLOR[r.value] : colors.surface,
                            opacity: readOnly ? 0.7 : 1,
                          }}
                        >
                          <Text style={{ ...typography.caption, color: selected ? colors.white : colors.textSecondary }}>
                            {r.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                  <RNTextInput
                    defaultValue={item.notes ?? ""}
                    editable={!readOnly}
                    placeholder="Notes (optional)"
                    placeholderTextColor={colors.textMuted}
                    onEndEditing={(e) => { const notes = e.nativeEvent.text || null; if (notes !== item.notes) keep({ items: { [item.key]: { notes } } }); }}
                    style={{
                      ...typography.caption,
                      color: colors.textPrimary,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: radius.sm,
                      paddingHorizontal: spacing.sm,
                      paddingVertical: spacing.xs,
                    }}
                  />
                </View>
              ))}
            </View>
          </View>
        );
      })}

      {INSPECTION_PHOTOS_ENABLED && jobId ? <InspectionPhotos jobId={jobId} photos={inspection.photos ?? []} waiting={held?.photos ?? []} readOnly={readOnly} onAdd={(blob) => box ? box.addPhoto(jobId, blob) : Promise.reject(new Error("Sign in again to add photos."))} /> : null}

      <Text style={sectionTitle}>Overall Notes</Text>
      <RNTextInput
        value={overallNotes}
        editable={!readOnly}
        onChangeText={setOverallNotes}
        onEndEditing={() => { if ((overallNotes || null) !== inspection.overallNotes) keep({ overallNotes: overallNotes || null }); }}
        multiline
        placeholder="Overall condition summary…"
        placeholderTextColor={colors.textMuted}
        style={{
          ...typography.body,
          color: colors.textPrimary,
          backgroundColor: colors.surface, ...(NightPlatform.OS === "web" && nightMaterial ? nightSurfaceStyle : {}),
          borderRadius: radius.lg,
          padding: spacing.lg,
          minHeight: 80,
          marginBottom: spacing.lg,
          textAlignVertical: "top",
        }}
      />

      {!readOnly && (
        <>
          <Button label="Finalize Inspection" onPress={handleFinalize} loading={finalizing} disabled={!online || !!held?.waiting} variant="destructive" />
          {!online || held?.waiting ? <Text style={{ ...typography.caption, color: colors.textMuted, marginTop: spacing.xs }}>You can finish once everything has been sent.</Text> : null}
        </>
      )}
      <View style={{ height: spacing.lg }} />
      <Button label="Back to Job" variant="ghost" onPress={() => router.back()} />
    </ScrollView>
  );
}

const sectionTitle = { ...typography.title, color: colors.textPrimary, marginBottom: spacing.sm } as const;
