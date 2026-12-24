// One photo of the car: take it, see it, take it again. Opens the back camera on a phone.
import { createElement, useEffect, useRef, useState } from "react";
import { Image, Platform, Text, View } from "react-native";
import { Button, colors, radius, spacing, typography } from "@autodeck/ui";
import { PHOTO_TYPES } from "../lib/inspection-photo-rules";
import { shrinkPhoto } from "@autodeck/ui/web";
import { PhotoThumb } from "./PhotoThumb";
import { heading } from "./floor-kit";

export function CarPhotoField({ label, hint, photo, stored, busy = false, onPick }: { label: string; hint?: string; photo: Blob | null; stored?: string | null; busy?: boolean; onPick: (photo: Blob) => void }) {
  const input = useRef<{ click: () => void } | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  useEffect(() => {
    if (!photo) { setUrl(null); return undefined; }
    const made = URL.createObjectURL(photo);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [photo]);
  if (Platform.OS !== "web") return null;
  async function pick(files: ArrayLike<Blob> | null) {
    const file = files?.[0];
    if (!file) return;
    if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) { setError("Use a JPEG, PNG or WebP photo."); return; }
    setError(null);
    setReading(true);
    try { onPick(await shrinkPhoto(file)); } finally { setReading(false); }
  }
  const has = Boolean(url || stored);
  return (
    <View style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={heading(18)}>{label}</Text>
      {url ? <Image source={{ uri: url }} accessibilityLabel={label} resizeMode="cover" style={{ width: "100%", height: 180, borderRadius: radius.lg, backgroundColor: colors.border }} /> : stored ? <PhotoThumb path={stored} size={120} /> : null}
      {hint ? <Text style={{ ...typography.caption, color: colors.textMuted }}>{hint}</Text> : null}
      {createElement("input", { ref: (el: { click: () => void } | null) => { input.current = el; }, type: "file", accept: PHOTO_TYPES.join(","), capture: "environment", disabled: busy || reading, "aria-label": label, onChange: (e: { target: { files: ArrayLike<Blob> | null; value: string } }) => { void pick(e.target.files); }, style: { display: "none" } })}
      <Button label={has ? "Take it again" : "Take photo"} size="md" variant="secondary" loading={busy || reading} disabled={busy || reading} onPress={() => input.current?.click()} />
      {error ? <Text accessibilityRole="alert" style={{ ...typography.caption, color: colors.error }}>{error}</Text> : null}
    </View>
  );
}
