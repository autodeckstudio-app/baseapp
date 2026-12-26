// A car comes in: one photo, km and marks it already had, on one screen. Then "Car is here".
import { useEffect, useRef, useState } from "react";
import { Text, View, useWindowDimensions } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { doc, getDoc, onSnapshot } from "firebase/firestore";
import { cameBeforeItsDay, jobStageCommand, type ServiceJob, type Vehicle } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { Button, ErrorState, LoadingState, TextInput } from "@autodeck/ui";
import { floor } from "@autodeck/ui/tokens";
import { db } from "../../../../lib/firebase";
import { advanceJobStatus } from "../../../../lib/studio-service";
import { arrivesHere, checkArrival, keepForItsDay, kmWarning, saveCarArrival, type Marks } from "../../../../lib/car-arrival";
import { uploadJobPhoto } from "../../../../lib/job-photo-upload";
import { carFace } from "../../../../lib/job-people";
import { useStudioDay } from "../../../../hooks/useStudioDay";
import { CarPhotoField } from "../../../../components/CarPhotoField";
import { Dock, FloorPage, Hall, HallCar, HallWords, Quiet, Section, Segment, TopBar, WIDE } from "../../../../components/floor-kit";

const MARKS: { id: Exclude<Marks, null>; label: string }[] = [{ id: "none", label: "No marks" }, { id: "some", label: "Has marks" }];

export default function CarArrivalScreen() {
  const { jobId } = useLocalSearchParams<{ jobId: string }>();
  const router = useRouter();
  const today = useStudioDay();
  const wide = useWindowDimensions().width >= WIDE;
  const [job, setJob] = useState<ServiceJob | null | undefined>(undefined);
  const [car, setCar] = useState<Vehicle | null>(null);
  const [km, setKm] = useState("");
  const [marks, setMarks] = useState<Marks>(null);
  const [damage, setDamage] = useState("");
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [readFailed, setReadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Survives a failed try, so the same photo is never uploaded twice.
  const sent = useRef<{ photo: Blob; path: string } | null>(null);
  const filled = useRef(false);

  useEffect(() => {
    setJob(undefined); setReadFailed(false); setCar(null); setKm(""); setMarks(null); setDamage(""); setPhoto(null); setError(null);
    filled.current = false;
    if (!jobId) return undefined;
    return onSnapshot(doc(db, COLLECTIONS.jobs(), jobId), (snap) => {
      const next = snap.exists() ? ({ ...snap.data(), id: snap.id } as ServiceJob) : null;
      setJob(next);
      if (!next || filled.current) return;
      filled.current = true;
      if (next.arrival) {
        setKm(next.arrival.odometer === null ? "" : String(next.arrival.odometer));
        setMarks(next.arrival.damage ? "some" : "none");
        setDamage(next.arrival.damage ?? "");
      }
      getDoc(doc(db, COLLECTIONS.vehicles(), next.vehicleId)).then((v) => setCar(v.exists() ? (v.data() as Vehicle) : null)).catch(() => undefined);
    }, () => setReadFailed(true));
  }, [jobId, attempt]);

  if (readFailed) return <ErrorState title="Car not loaded" message="Check your internet and try again." onRetry={() => setAttempt((n) => n + 1)} />;
  if (job === undefined) return <LoadingState />;
  if (job === null) return <ErrorState title="Job not found" />;
  const closed = job.status === "DELIVERED" || job.status === "CANCELLED";
  if (closed) return <ErrorState title="This visit is closed" message="Nothing can be added now." />;
  const moves = arrivesHere(job);
  const open = () => router.replace(`/(tabs)/jobs/${job.id}`);

  // Here before its day: it waits outside, so its bay is not taken from the cars booked now.
  const early = cameBeforeItsDay(job, today), itsDay = new Date(job.scheduledAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long" });

  async function save(startNow = true) {
    if (!job || busy) return;
    const check = checkArrival({ km, marks, damage, photo });
    if (!check.ok) { setError(check.error); return; }
    setBusy(true); setError(null);
    try {
      let updatedAt = job.updatedAt;
      if (check.touched) {
        if (photo && sent.current?.photo !== photo) sent.current = { photo, path: await uploadJobPhoto("issueCarPhotoUploadUrl", job.id, photo) };
        updatedAt = (await saveCarArrival(job.id, { ...check.input, photo: photo ? sent.current!.path : null })).updatedAt;
      }
      if (early && !startNow && job.bookingId) await keepForItsDay(job.bookingId);
      else if (moves) await advanceJobStatus(job.id, undefined, undefined, undefined, undefined, undefined, jobStageCommand({ status: job.status, updatedAt }));
      open();
    } catch (err) {
      setError(err instanceof Error && err.message && !/^internal$/i.test(err.message) ? err.message : "Not saved. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  }

  const warning = kmWarning(km, car?.odometer);
  const face = carFace(car ?? job.vehicleSnapshot);
  const buttons = (
    <View style={{ gap: 8 }}>
      {error ? <Text accessibilityRole="alert" style={{ fontSize: 13, lineHeight: 20, fontWeight: "600", color: floor.late }}>{error}</Text> : null}
      <Button label={early ? `Keep it for ${itsDay}` : moves ? "Car is here" : "Save"} fullWidth loading={busy} disabled={busy} onPress={() => void save(!early)} />
      {early ? <Button label="Start today instead" variant="ghost" disabled={busy} onPress={() => void save()} /> : null}
      {moves || job.arrival ? null : <Button label="Skip" variant="ghost" disabled={busy} onPress={open} />}
    </View>
  );
  return (
    <View style={{ flex: 1 }}>
      <FloorPage label={face.name} docked hall={(
        <Hall>
          <TopBar onBack={() => (router.canGoBack() ? router.back() : open())} />
          <HallCar look={face.look} name={face.name} />
          <HallWords title={face.name} sub={face.plate || undefined}>{wide ? <View style={{ marginTop: 16 }}>{buttons}</View> : null}</HallWords>
        </Hall>
      )}>
        <CarPhotoField label="Photo of the car" hint="The customer sees this as the before photo." photo={photo} stored={job.arrival?.photo ?? null} busy={busy} onPick={setPhoto} />
        <View>
          <TextInput label="Km on the meter" keyboardType="number-pad" inputMode="numeric" maxLength={9} value={km} onChangeText={(v) => { setKm(v); setError(null); }} placeholder="41230" />
          {warning ? <Quiet>{warning}</Quiet> : null}
        </View>
        <Section title="Marks it came with">
          <Segment label="Marks it came with" value={marks ?? ("" as "none" | "some" | "")} options={MARKS as { id: "none" | "some" | ""; label: string }[]} onChange={(v) => { setMarks((v || null) as Marks); setError(null); }} />
          {marks === "some" ? <TextInput label="Where are they?" value={damage} onChangeText={(v) => { setDamage(v); setError(null); }} maxLength={500} multiline placeholder="Scratch on the left door" /> : null}
        </Section>
      </FloorPage>
      {wide ? null : <Dock>{buttons}</Dock>}
    </View>
  );
}
