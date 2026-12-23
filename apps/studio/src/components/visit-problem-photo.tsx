import { useState } from "react";
import { Image, Text, View } from "react-native";
import { Button, colors, radius, typography } from "@autodeck/ui";
import { getVisitPhotoUrl } from "../lib/expected-visits";

/** The photo a customer sent with a planned visit. Loaded only when staff ask for it, to save data on the floor. */
export function VisitProblemPhoto({ visitId }: { visitId: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function show() {
    setBusy(true); setFailed(false);
    try { setUrl(await getVisitPhotoUrl(visitId)); } catch { setFailed(true); } finally { setBusy(false); }
  }
  if (url) return <Image source={{ uri: url }} accessibilityLabel="Photo from the customer" resizeMode="contain" onError={() => { setUrl(null); setFailed(true); }} style={{ width: "100%", height: 240, borderRadius: radius.md, backgroundColor: colors.border }} />;
  return (
    <View style={{ alignItems: "flex-start" }}>
      <Button label="See photo" size="md" variant="secondary" fullWidth={false} loading={busy} disabled={busy} onPress={() => void show()} />
      {failed ? <Text accessibilityRole="alert" style={{ ...typography.caption, color: colors.error }}>The photo could not load. Try again.</Text> : null}
    </View>
  );
}
