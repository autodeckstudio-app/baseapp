// Giving the car back: the warranty card, filled from the job, and one button. Nothing to type (owner, 26 Dec 2026).
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { faceView, jobStageCommand, olderLabel, olderOnCar, warrantyFaces, type Protection, type SavedWarrantyTerms, type Service, type ServiceJob, type WorkPart } from "@autodeck/core";
import { Button } from "@autodeck/ui";
import { WarrantyCard } from "@autodeck/ui/native";
import { getCurrentProtections, handOverCar } from "../lib/studio-service";
import { handOverVisit } from "../lib/visit-service";
import { newest } from "../lib/on-its-way";
import { Note, Panel, Quiet, TextLink, TickRow } from "./floor-kit";

export function HandOver({ job, car, parts, services, terms, settled, onDone, onCancel, onChange }: { job: ServiceJob; car: string; parts: readonly WorkPart[]; services: ReadonlyMap<string, Service>; terms: SavedWarrantyTerms | undefined; /** Waits for ticks still on their way: the job's newest version. */ settled: () => Promise<string | undefined>; onDone: () => void; onCancel: () => void; /** Another product was used, or its number is missing. */ onChange: (part: WorkPart) => void }) {
  const faces = warrantyFaces(parts, job.fitted, (id) => services.get(id), terms);
  const [records, setRecords] = useState<Protection[]>([]);
  const [off, setOff] = useState<readonly string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true), sending = useRef(false), asks = faces.length > 0 && !job.visitId;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    let live = true;
    setRecords([]);
    if (asks) void getCurrentProtections(job.vehicleId, job.tenantId).then((r) => { if (live) setRecords(r); }, () => undefined);
    return () => { live = false; };
  }, [asks, job.vehicleId, job.tenantId]);
  const older = asks ? olderOnCar(records, faces, job.fitted) : [];

  async function give() {
    if (sending.current) return;
    sending.current = true; setBusy(true); setError(null);
    try {
      const version = await settled();
      if (job.visitId) await handOverVisit(job.id);
      else await handOverCar(job.id, older.filter((p) => off.includes(p.id)).map((p) => ({ targetProtectionId: p.id, expectedRevision: p.revision ?? 0 })), jobStageCommand({ ...job, updatedAt: newest(version, job.updatedAt)! }));
      if (alive.current) onDone();
    } catch (e) { if (alive.current) setError(e instanceof Error && e.message && !/^internal$/i.test(e.message) ? e.message : "The car is not given back yet. Try once more."); }
    finally { sending.current = false; if (alive.current) setBusy(false); }
  }
  return (
    <View style={{ gap: 14 }}>
      {faces.map((f) => { const v = faceView(f), part = parts.find((p) => p.lineId === f.lineId); return <View key={v.key} style={{ gap: 6 }}>
        <WarrantyCard testID={`card-${v.key}`} type={v.type} product={v.product} detail={v.detail} car={car} covered={v.covered} dates={v.dates} />
        {part ? <View style={{ alignItems: "flex-start" }}><TextLink label="Change" disabled={busy} onPress={() => onChange(part)} /></View> : null}
      </View>; })}
      {older.length ? <Panel label="Older film on this car">{older.map((p, i) => <TickRow key={p.id} first={i === 0} on={off.includes(p.id)} label={`Old ${olderLabel(p)} was taken off`} onPress={() => setOff((o) => (o.includes(p.id) ? o.filter((x) => x !== p.id) : [...o, p.id]))} />)}</Panel> : null}
      <Quiet>{job.visitId ? "Every job in this visit goes home together. The customer sees it at once." : "The customer sees it in their app at once."}</Quiet>
      {error ? <Note bad>{error}</Note> : null}
      <Button label="Give the car back" loading={busy} disabled={busy} onPress={() => void give()} />
      <Button label="Not yet" variant="secondary" disabled={busy} onPress={onCancel} />
    </View>
  );
}
