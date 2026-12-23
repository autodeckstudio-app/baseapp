import { createElement, useEffect, useRef, useState } from "react";
import { Image, Platform, Text, View } from "react-native";
import { colors, spacing, radius, typography, Button } from "@autodeck/ui";
import { PhotoThumb } from "./PhotoThumb";
import { MAX_PHOTOS, checkPhotoUpload, isJobPhotoPath } from "../lib/inspection-photo-rules";
import { shrinkPhoto } from "@autodeck/ui/web";
import type { SavedPhoto } from "../lib/check-up-outbox";

/** A photo still on this phone. */
function WaitingThumb({ blob }: { blob: Blob }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const made = URL.createObjectURL(blob);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [blob]);
  return (
    <View accessibilityLabel="Photo waiting to send" style={{ width: 88, height: 88, borderRadius: radius.md, overflow: "hidden", backgroundColor: colors.border, opacity: 0.6 }}>
      {url ? <Image source={{ uri: url }} style={{ width: 88, height: 88 }} resizeMode="cover" /> : null}
    </View>
  );
}

type PickedFiles = ArrayLike<Blob> | null;

/** Damage and condition photos for an inspection. Each is kept on the phone first and sent after. The customer can read the inspection they are attached to. */
export function InspectionPhotos({ jobId, photos, waiting, readOnly, onAdd }: { jobId: string; photos: string[]; waiting: SavedPhoto[]; readOnly: boolean; onAdd: (blob: Blob) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const input = useRef<{ click: () => void } | null>(null);
  async function onFiles(files: PickedFiles) {
    if (!files || files.length === 0 || busy) return;
    setBusy(true); setNote(null);
    let count = photos.length + waiting.length;
    try {
      for (const f of Array.from(files as ArrayLike<Blob>)) {
        const c = checkPhotoUpload(f.type, count);
        if (!c.ok) { setNote(c.error); break; }
        await onAdd(await shrinkPhoto(f));
        count += 1;
      }
    } catch (e) {
      setNote(e instanceof Error && /photo/i.test(e.message) ? e.message : "This phone could not keep the photo. Free some space and try again.");
    } finally { setBusy(false); }
  }
  const valid = photos.filter((p) => isJobPhotoPath(p, jobId));
  const unreadable = photos.length - valid.length;
  return (
    <View style={{ marginBottom: spacing.lg, gap: spacing.sm }}>
      <Text style={{ ...typography.caption, color: colors.textMuted, textTransform: "uppercase", letterSpacing: 1 }}>Photos</Text>
      <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm }}>
        <Text style={{ ...typography.body, color: colors.textPrimary }}>{`${valid.length} of ${MAX_PHOTOS} photos attached`}</Text>
        {unreadable > 0 ? <Text style={{ ...typography.caption, color: colors.textMuted }}>{`${unreadable} older ${unreadable === 1 ? "entry is" : "entries are"} not a photo this app can show.`}</Text> : null}
        {photos.length + waiting.length > 0 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {valid.map((p) => <PhotoThumb key={p} path={p} />)}
            {waiting.map((p) => <WaitingThumb key={p.id} blob={p.blob} />)}
          </View>
        ) : null}
        {!readOnly && Platform.OS === "web" ? (
          <>
            {createElement("input", { ref: (el: { click: () => void } | null) => { input.current = el; }, type: "file", accept: "image/jpeg,image/png,image/webp", multiple: true, disabled: busy, "aria-label": "Add inspection photos", onChange: (e: { target: { files: PickedFiles } }) => void onFiles(e.target.files), style: { display: "none" } })}
            <Button label="Add photos" size="md" variant="secondary" fullWidth={false} loading={busy} disabled={busy || photos.length + waiting.length >= MAX_PHOTOS} onPress={() => input.current?.click()} />
          </>
        ) : null}
        {waiting.length ? <Text style={{ ...typography.caption, color: colors.textMuted }}>{`${waiting.length} waiting to send`}</Text> : null}
        {note ? <Text accessibilityRole="alert" style={{ ...typography.caption, color: colors.error }}>{note}</Text> : null}
      </View>
    </View>
  );
}
