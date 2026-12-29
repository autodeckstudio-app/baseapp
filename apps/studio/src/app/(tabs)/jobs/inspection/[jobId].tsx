// The car check: how each part looks, notes and photos. Every change is kept on this phone first, then sent.
import { useEffect, useState } from "react";
import { View, Text, useWindowDimensions } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { listenToInspection, finalizeInspection, inspectionLoadMessage } from "../../../../lib/inspection-service";
import type { Inspection, InspectionArea, InspectionRating } from "@autodeck/core";
import { Button } from "@autodeck/ui";
import { floor } from "@autodeck/ui/tokens";
import { INSPECTION_PHOTOS_ENABLED } from "../../../../lib/backend-features";
import { useOnline } from "@autodeck/ui/native";
import { useCheckUps } from "../../../../hooks/useCheckUps";
import { withEdit, type CheckUpEdit } from "../../../../lib/check-up-outbox";
import { InspectionPhotos } from "../../../../components/InspectionPhotos";
import { CheckUpNote } from "../../../../components/check-up-note";
import { DeskPage, NotReady } from "../../../../components/DeskPage";
import { Dock, ListRow, Note, Panel, Quiet, Section, Segment, WIDE, field } from "../../../../components/floor-kit";
import { Sheet } from "../../../../components/Sheet";

const AREA_LABELS: Record<InspectionArea, string> = {
  exterior: "Outside",
  glass: "Glass",
  interior: "Inside",
  service_specific: "For this service",
};

const RATINGS: { id: InspectionRating; label: string }[] = [
  { id: "good", label: "Good" },
  { id: "fair", label: "OK" },
  { id: "poor", label: "Bad" },
  { id: "not_applicable", label: "Not here" },
];

export default function InspectionScreen() {
  const { jobId, car } = useLocalSearchParams<{ jobId: string; car?: string }>();
  const wide = useWindowDimensions().width >= WIDE;
  const box = useCheckUps();
  const online = useOnline();
  const [live, setLive] = useState<Inspection | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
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
    catch(err){setError(err instanceof Error?err.message:"That was not saved. Try again.");}
    finally{setFinalizing(false);}
  }

  const back = `/(tabs)/jobs/${jobId}`;
  if (!inspection) return <DeskPage title="Car check" back={back}>{inspection === null && !error ? <Quiet>No check was started for this car.</Quiet> : <NotReady error={error} onRetry={() => setRetryTick((n) => n + 1)} />}</DeskPage>;

  const refused = held?.saved?.refused;
  const status = notKept ? "This phone is full, so the last change was not kept. Free some space and enter it again."
    : refused ? "These changes were not accepted"
    : held?.sending ? "Sending your changes"
    : held?.waiting ? "Saved on this phone. It sends by itself when there is internet."
    : !online ? "No internet. Carry on: everything is saved on this phone."
    : error;
  const areas: InspectionArea[] = ["exterior", "glass", "interior", "service_specific"];
  const finish = readOnly ? null : (
    <View style={{ gap: 8 }}>
      <Button label="Finish check" onPress={() => setConfirming(true)} loading={finalizing} disabled={!online || !!held?.waiting} />
      {!online || held?.waiting ? <Quiet>You can finish once everything has been sent.</Quiet> : null}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <DeskPage title="Car check" sub={readOnly ? "Finished" : "Tap how each part looks"} back={back} docked={!readOnly}>
        {status ? (
          <Panel>
            <ListRow title={status} sub={refused || undefined} wrap long />
            {refused ? <ListRow title="Remove them from this phone" end="Remove" onPress={() => { if (jobId) void box?.discard(jobId); }} /> : null}
          </Panel>
        ) : null}
        {areas.map((area) => {
          const items = inspection.checklist.filter((i) => i.area === area);
          if (items.length === 0) return null;
          return (
            <Section key={area} title={AREA_LABELS[area]}>
              <Panel>
                {items.map((item) => (
                  <View key={item.key} style={{ paddingVertical: 14, gap: 10 }}>
                    <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: "700", color: floor.ink }}>{item.label}</Text>
                    <Segment<InspectionRating | ""> label={item.label} disabled={readOnly} value={item.rating ?? ""} options={RATINGS} onChange={(rating) => { if (rating) keep({ items: { [item.key]: { rating } } }); }} />
                    <CheckUpNote accessibilityLabel={`Notes, ${item.label}`} saved={item.notes ?? null} editable={!readOnly} placeholder="Note" placeholderTextColor={floor.soft} onSave={(notes) => keep({ items: { [item.key]: { notes } } })} style={field} />
                  </View>
                ))}
              </Panel>
            </Section>
          );
        })}
        {INSPECTION_PHOTOS_ENABLED && jobId ? <InspectionPhotos jobId={jobId} photos={inspection.photos ?? []} waiting={held?.photos ?? []} readOnly={readOnly} onAdd={(blob) => box ? box.addPhoto(jobId, blob) : Promise.reject(new Error("Sign in again to add photos."))} /> : null}
        <Section title="Anything else?">
          <CheckUpNote accessibilityLabel="Overall notes" saved={inspection.overallNotes ?? null} editable={!readOnly} onSave={(overall) => keep({ overallNotes: overall })} multiline placeholder="How the car looks overall" placeholderTextColor={floor.soft} style={{ ...field, minHeight: 104, textAlignVertical: "top" }} />
        </Section>
        {wide ? finish : null}
      </DeskPage>
      {!wide && finish ? <Dock step>{finish}</Dock> : null}
      <Sheet open={confirming} title="Finish this check?" onClose={() => setConfirming(false)}>
        <Quiet>You cannot change it after this.</Quiet>
        {error ? <Note bad>{error}</Note> : null}
        <Button label="Finish check" loading={finalizing} onPress={() => void confirmFinalize()} />
        <Button label="Keep checking" variant="ghost" onPress={() => setConfirming(false)} disabled={finalizing} />
      </Sheet>
    </View>
  );
}
