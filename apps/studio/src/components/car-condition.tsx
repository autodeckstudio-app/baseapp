// The two photos of a visit and what was noted when the car came in. The ready photo saves as soon as it is taken.
import { useState } from "react";
import { Text, View } from "react-native";
import { ListRow, panel } from "./floor-kit";
import type { ServiceJob } from "@autodeck/core";
import { colors, typography } from "@autodeck/ui";
import { saveCarReadyPhoto } from "../lib/car-arrival";
import { uploadJobPhoto } from "../lib/job-photo-upload";
import { CarPhotoField } from "./CarPhotoField";
import { PhotoThumb } from "./PhotoThumb";

const card = { ...panel, padding: 14, gap: 10 };
const isOpen = (job: ServiceJob) => job.status !== "DELIVERED" && job.status !== "CANCELLED";

export function CarArrivalNote({ job, onEdit }: { job: ServiceJob; onEdit: () => void }) {
  const a = job.arrival;
  if (!a && (!isOpen(job) || job.status === "PENDING_VEHICLE")) return null;
  const note = a ? [a.odometer === null ? "Km not noted" : `${a.odometer.toLocaleString("en-IN")} km`, a.damage ?? "no marks"].join(", ") : "No photo, km or marks yet";
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      {a?.photo ? <PhotoThumb path={a.photo} size={52} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}><ListRow title="When it came in" sub={note} {...(isOpen(job) ? { end: a ? "Change" : "Add", onPress: onEdit } : {})} /></View>
    </View>
  );
}

export function CarReadyPhoto({ job }: { job: ServiceJob }) {
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (job.status !== "QUALITY_CHECK" && job.status !== "READY_FOR_DELIVERY") return null;
  async function keep(next: Blob) {
    setPhoto(next); setBusy(true); setError(null);
    try { await saveCarReadyPhoto(job.id, await uploadJobPhoto("issueCarPhotoUploadUrl", job.id, next)); }
    catch { setPhoto(null); setError("The photo was not saved. Check your internet and take it again."); }
    finally { setBusy(false); }
  }
  return (
    <View style={card}>
      <CarPhotoField label="Photo of the finished car" hint="The customer sees this next to the photo from when it came in." photo={photo} stored={job.readyPhoto?.path ?? null} busy={busy} onPick={(p) => void keep(p)} />
      {error ? <Text accessibilityRole="alert" style={{ ...typography.caption, color: colors.error }}>{error}</Text> : null}
    </View>
  );
}
