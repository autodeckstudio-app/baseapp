import { useEffect, useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { Inspection, InspectionArea } from "@autodeck/core";
import { listenToInspection } from "../../../lib/inspection-service";
import { space } from "@autodeck/ui/theme";
import { Button, Chip, Kicker, Loading, Notice, Pane, Row, Screen, T } from "../../../ui/kit";
import { ObjectHeader } from "../../../ui/ObjectHeader";

const AREA_LABELS: Record<InspectionArea, string> = {
  exterior: "Exterior",
  glass: "Glass",
  interior: "Interior",
  service_specific: "Service-specific",
};

const RATING_LABELS: Record<string, string> = {
  good: "Good",
  fair: "Fair",
  poor: "Poor",
  not_applicable: "N/A",
};

function ratingTone(rating: string): "neutral" | "accent" | "premium" | "danger" {
  if (rating === "good") return "premium";
  if (rating === "fair") return "accent";
  if (rating === "poor") return "danger";
  return "neutral";
}

export default function InspectionScreen() {
  const { jobId } = useLocalSearchParams<{ jobId: string }>();
  const router = useRouter();
  const [inspection, setInspection] = useState<Inspection | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  const [retryTick,setRetryTick] = useState(0);
  useEffect(() => {
    setError(null);
    if (!jobId) {setInspection(null);return undefined;}
    setInspection(undefined);
    let alive=true;const stop=listenToInspection(jobId, value=>{if(alive){setInspection(value);setError(null)}}, () => {if(alive)setError("Your report could not load. Check your connection and retry.")});return()=>{alive=false;stop()};
  }, [jobId,retryTick]);

  if (error) {
    return (
      <Screen header={<ObjectHeader object="tools" title="Check-up report" />}>
        <Notice title="Couldn't load the inspection" body={error} action={<Button kind="quiet" icon="refresh" label="Retry" onPress={() => setRetryTick(n=>n+1)} />} />
      </Screen>
    );
  }
  if (inspection === undefined) return <Loading label="Opening the report" />;
  if (inspection === null || inspection.status !== "finalized") {
    return (
      <Screen header={<ObjectHeader object="tools" title="Check-up report" />}>
        <Notice
          title="No inspection report yet"
          body="It shows here once the studio has finished checking your car."
          action={<Button kind="quiet" label="Go back" onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)/bookings")} />}
        />
      </Screen>
    );
  }

  const areas: InspectionArea[] = ["exterior", "glass", "interior", "service_specific"];

  return (
    <Screen
      header={<ObjectHeader object="document" title="Inspection report" sub={inspection.serviceName} />}
    >
      {areas.map((area) => {
        const items = inspection.checklist.filter((i) => i.area === area);
        if (items.length === 0) return null;
        return (
          <View key={area} style={{ gap: space.line }}>
            <View style={{flexDirection:"row",alignItems:"center",gap:12}}><T role="heading">{AREA_LABELS[area]}</T><Chip label={String(items.length)} /></View>
            <Pane pad="inset"><View style={{gap:6}}>
              {items.map((item, idx) => (
                <Row
                  key={item.key}
                  title={item.label}
                  detail={item.notes ?? undefined}
                  trailing={item.rating ? <Chip label={RATING_LABELS[item.rating] ?? item.rating} tone={ratingTone(item.rating)} /> : null}
                  last={idx === items.length - 1}
                />
              ))}
            </View></Pane>
          </View>
        );
      })}

      {inspection.overallNotes ? (
        <View style={{ gap: space.line }}>
          <Kicker>Overall notes</Kicker>
          <Pane pad="inset">
            <T>{inspection.overallNotes}</T>
          </Pane>
        </View>
      ) : null}

      <Button label="Go back" kind="quiet" onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)/bookings")} />
    </Screen>
  );
}
