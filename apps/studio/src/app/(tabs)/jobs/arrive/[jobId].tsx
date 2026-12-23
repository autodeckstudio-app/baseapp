// A car comes in: one photo, km and marks it already had, on one screen. Then "Car is here".
import { L } from "../../../../lib/language";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { doc, getDoc, onSnapshot } from "firebase/firestore";
import { jobStageCommand, type ServiceJob, type Vehicle } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { Button, ErrorState, LoadingState, TextInput, colors, radius, spacing, typography } from "@autodeck/ui";
import { db } from "../../../../lib/firebase";
import { advanceJobStatus } from "../../../../lib/studio-service";
import { arrivesHere, checkArrival, kmWarning, saveCarArrival, type Marks } from "../../../../lib/car-arrival";
import { uploadJobPhoto } from "../../../../lib/job-photo-upload";
import { CarPhotoField } from "../../../../components/CarPhotoField";

const MARKS: { id: Exclude<Marks, null>; label: string }[] = [{ id: "none", label: "No marks" }, { id: "some", label: "Has marks" }];

export default function CarArrivalScreen() {
  const { jobId } = useLocalSearchParams<{ jobId: string }>();
  const router = useRouter();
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

  async function save() {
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
      if (moves) await advanceJobStatus(job.id, undefined, undefined, undefined, undefined, undefined, jobStageCommand({ status: job.status, updatedAt }));
      open();
    } catch (err) {
      setError(err instanceof Error && err.message && !/^internal$/i.test(err.message) ? err.message : "Not saved. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  }

  const warning = kmWarning(km, car?.odometer);
  return (
    <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.lg, paddingBottom: 130, width: "100%", maxWidth: 640, alignSelf: "center", gap: spacing.lg }}>
      <View style={{ gap: 4 }}>
        <Text style={{ ...typography.heading, color: colors.textPrimary }}>{car ? `${car.make} ${car.model}` : "Car"}</Text>
        {car?.registrationNumber ? <Text style={{ ...typography.body, color: colors.textMuted }}>{car.registrationNumber}</Text> : null}
      </View>
      <CarPhotoField label="Photo of the car" hint="The customer sees this as the before photo." photo={photo} stored={job.arrival?.photo ?? null} busy={busy} onPick={setPhoto} />
      <View>
        <TextInput label="Km on the meter" keyboardType="number-pad" inputMode="numeric" maxLength={9} value={km} onChangeText={(v) => { setKm(v); setError(null); }} placeholder="41230" />
        {warning ? <Text style={{ ...typography.caption, color: colors.textPrimary }}>{warning}</Text> : null}
      </View>
      <View style={{ gap: spacing.sm }}>
        <Text style={{ ...typography.captionMedium, color: colors.textSecondary }}><L>Already damaged?</L></Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="Already damaged" style={{ flexDirection: "row", gap: spacing.sm }}>
          {MARKS.map((m) => (
            <Pressable key={m.id} accessibilityRole="radio" accessibilityState={{ checked: marks === m.id }} aria-checked={marks === m.id} onPress={() => { setMarks(m.id); setError(null); }}
              style={{ flex: 1, minHeight: 52, borderRadius: radius.lg, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface, borderWidth: marks === m.id ? 2 : 1, borderColor: marks === m.id ? colors.textPrimary : colors.border }}>
              <Text style={{ ...typography.bodyMedium, color: colors.textPrimary }}>{m.label}</Text>
            </Pressable>
          ))}
        </View>
        {marks === "some" ? <TextInput label="Where are the marks?" value={damage} onChangeText={(v) => { setDamage(v); setError(null); }} maxLength={500} multiline placeholder="Scratch on the left door" /> : null}
      </View>
      {error ? <Text accessibilityRole="alert" style={{ ...typography.body, color: colors.error }}>{error}</Text> : null}
      <Button label={moves ? "Car is here" : "Save"} loading={busy} disabled={busy} onPress={() => void save()} />
      {moves || job.arrival ? null : <Button label="Skip" variant="ghost" disabled={busy} onPress={open} />}
    </ScrollView>
  );
}
