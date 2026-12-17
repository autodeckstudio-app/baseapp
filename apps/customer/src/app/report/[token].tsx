// Public car history report. Anyone with the link can open it, signed in or not (NavigationGuard lets
// the "report" group through). Shows the car, finished visits and AutoDeck-recorded cover; prices only
// when the owner chose to show them.
import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import type { CarReport } from "@autodeck/core";
import { space } from "@autodeck/ui/theme";
import { Button, Chip, Kicker, LinkAction, Loading, Notice, Pane, Plate, Screen, T, rupees } from "../../ui/kit";
import { CAR_REPORT_RELEASE_ENABLED } from "../../lib/release-gates";
import { carReportErrorText, getCarReport } from "../../lib/car-report-service";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const month = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { month: "short", year: "numeric" });

export default function CarReportScreen() {
  if (!CAR_REPORT_RELEASE_ENABLED) {
    return <Screen><Notice title="Report not available" body="Car history sharing is not available." /></Screen>;
  }
  return <EnabledCarReportScreen />;
}

function EnabledCarReportScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const [report, setReport] = useState<CarReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    setError(null);
    getCarReport(String(token ?? "")).then((r) => { if (alive) setReport(r); }, (e) => { if (alive) setError(carReportErrorText(e)); });
    return () => { alive = false; };
  }, [token, tick]);

  if (error) return <Screen><Notice title="Report not available" body={error} action={error.startsWith("Could not") ? <Button label="Try again" onPress={() => setTick((n) => n + 1)} /> : undefined} /></Screen>;
  if (!report) return <Loading label="Opening car history" />;

  const { car } = report;
  const sub = [car.year ? String(car.year) : null, report.since ? `With AutoDeck since ${month(report.since)}` : null].filter(Boolean).join(" · ");
  return (
    <Screen>
      <View style={{ gap: space.hair }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Kicker>Car history</Kicker>
          <Chip small tone="accent" label="Verified by AutoDeck" />
        </View>
        <T role="title">{`${car.make} ${car.model}`}</T>
        {sub ? <T role="caption" tone="secondary">{sub}</T> : null}
        {car.plate ? <View style={{ alignSelf: "flex-start", marginTop: 4 }}><Plate value={car.plate} /></View> : null}
      </View>

      <Pane pad="inset">
        <View style={{ flexDirection: "row", gap: 16 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T role="title">{String(report.visitCount)}</T>
            <T role="caption" tone="secondary">{report.visitCount === 1 ? "Visit" : "Visits"}</T>
          </View>
          {report.cover.slice(0, 1).map((c) => (
            <View key={c.label} style={{ flex: 2, gap: 2 }}>
              <T role="bodyStrong">{day(c.until)}</T>
              <T role="caption" tone="secondary">{`${c.label} covered until`}</T>
            </View>
          ))}
        </View>
      </Pane>
      {report.cover.slice(1).map((c) => <T key={c.label} role="caption" tone="secondary">{`${c.label} covered until ${day(c.until)}`}</T>)}

      <Kicker>Every visit</Kicker>
      {report.visits.length === 0 ? (
        <Notice title="No finished visits yet" body="Visits show here once the car is handed back." />
      ) : (
        <Pane pad="gap">
          {report.visits.map((v, i) => (
            <View key={`${v.date}-${i}`} style={{ flexDirection: "row", gap: 12, paddingVertical: 12, paddingHorizontal: 16 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <T role="bodyStrong">{v.services.join(", ")}</T>
                <T role="caption" tone="secondary">{day(v.date)}</T>
              </View>
              {v.totalPaise !== null ? <T role="body">{rupees(v.totalPaise)}</T> : null}
            </View>
          ))}
        </Pane>
      )}
      <T role="caption" tone="secondary">{`From AutoDeck's own records, ${day(report.generatedAt)}. Work done elsewhere is not shown.`}</T>
      {Platform.OS === "web" ? <LinkAction label="Save as PDF" onPress={() => (globalThis as { print?: () => void }).print?.()} /> : null}
    </Screen>
  );
}
