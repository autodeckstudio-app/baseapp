import { useEffect, useState } from "react";
// The You page opens with the customer: photo, name and email on one line, on the dark part of the page.
import { Image, Pressable, Text, View } from "react-native";
import { floor, stage, stageHeading } from "@autodeck/ui/tokens";
import { L } from "../lib/i18n";
import { metrics } from "../lib/metrics";
import { ProfilePhotoPicker } from "./ProfilePhotoPicker";

export function ProfileHero({ name, email, photoUrl, photoScope, onEdit }: { name: string; photoScope?: string; photoUrl?: string | null | undefined; email?: string | null | undefined; onEdit: () => void }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [photoUrl]);
  return (
    <View testID="profile-hero" style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58 }}>
      <View style={{ width: 56, height: 56 }}>
        <View style={{ overflow: "hidden", width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: stage.chip, borderWidth: 1, borderColor: "rgba(255,255,255,.3)" }}>
          {photoUrl && !failed ? <Image accessibilityLabel="Your Google profile photo" source={{ uri: photoUrl }} onError={() => setFailed(true)} style={{ width: 56, height: 56 }} /> : <Text style={{ color: floor.onInk, fontSize: 18, fontWeight: "700" }}>{(name.trim()[0] ?? "A").toUpperCase()}</Text>}
        </View>
        <ProfilePhotoPicker scope={photoScope ?? JSON.stringify([name, email, photoUrl])} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: metrics.identityGap / 4 }}>
        <Text accessibilityRole="header" style={{ ...stageHeading, fontSize: 19, lineHeight: 24, color: stage.onNight } as never}>{name}</Text>
        {/* A long address shrinks a little and then wraps; it is never cut. */}
        {email ? <Text style={{ color: stage.softOnNight, fontSize: email.length > 26 ? 12 : 13, lineHeight: 18 }}>{email}</Text> : null}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Edit name" onPress={onEdit} style={({ pressed }) => ({ minWidth: 44, minHeight: 44, alignItems: "flex-end", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
        <Text style={{ color: stage.softOnNight, fontSize: 13, fontWeight: "600", textDecorationLine: "underline" }}><L>Edit</L></Text>
      </Pressable>
    </View>
  );
}
