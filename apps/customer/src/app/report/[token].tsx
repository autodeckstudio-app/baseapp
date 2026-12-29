// Public car history report. Anyone with the link can open it, signed in or not (NavigationGuard lets
// the "report" group through). Shows the car, finished visits and AutoDeck-recorded cover; prices only
// when the owner chose to show them.
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { useLocalSearchParams } from "expo-router";
import type { CarReport } from "@autodeck/core";
import { Button, Loading, Notice, Screen, T, formatPlate, rupees } from "../../ui/kit";
import { Dock, STEP_ROOM } from "../../ui/Dock";
import { Panel, PanelRow, Section } from "../../ui/floor";
import { ObjectHeader } from "../../ui/ObjectHeader";
import { CAR_REPORT_RELEASE_ENABLED } from "../../lib/release-gates";
import { carReportErrorText, getCarReport } from "../../lib/car-report-service";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const month = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { month: "short", year: "numeric" });

const plain = <ObjectHeader object="document" title="Car history" sub="Checked by AutoDeck" />;

export default function CarReportScreen() {
  if (!CAR_REPORT_RELEASE_ENABLED) {
    return <Screen header={plain}><Notice title="Report not available" body="Car history sharing is not available." /></Screen>;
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

  if (error) return <Screen header={plain}><Notice title="Report not available" body={error} action={error.startsWith("Could not") ? <Button kind="quiet" label="Try again" onPress={() => setTick((n) => n + 1)} /> : undefined} /></Screen>;
  if (!report) return <Loading label="Opening car history" />;

  const { car } = report;
  const name = [`${car.make} ${car.model}`, car.year].filter(Boolean).join(", ");
  const save = Platform.OS === "web" ? { label: "Save as PDF", onPress: () => (globalThis as { print?: () => void }).print?.() } : null;
  return (
    <Screen header={<ObjectHeader object="document" title={car.plate ? formatPlate(car.plate) : name} sub={car.plate ? name : "Car history, checked by AutoDeck"} />}
      {...(save ? { bottomClearance: STEP_ROOM, dock: <Dock step price={null} sub={`${report.visitCount} ${report.visitCount === 1 ? "visit" : "visits"}${report.since ? ` since ${month(report.since)}` : ""}`} main={save} /> } : {})}>
      {report.cover.length ? <Section name="Still covered"><Panel>{report.cover.map((c) => <PanelRow key={c.label} object="surface" title={c.label} value={`Until ${day(c.until)}`} />)}</Panel></Section> : null}
      <Section name="Every visit">
        {report.visits.length ? <Panel>{report.visits.map((v, i) => <PanelRow key={`${v.date}-${i}`} object="services" title={v.services.join(", ")} sub={day(v.date)} value={v.totalPaise === null ? null : rupees(v.totalPaise)} />)}</Panel>
          : <Notice title="No finished visits yet" body="They show here once the car is handed back." />}
      </Section>
      <T role="caption" tone="secondary">{`Car history from AutoDeck's own records, ${day(report.generatedAt)}. Work done elsewhere is not shown.`}</T>
    </Screen>
  );
}
