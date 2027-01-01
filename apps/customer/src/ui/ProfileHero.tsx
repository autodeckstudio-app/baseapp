import { useEffect, useState } from "react";
// The You page opens with the customer: photo, name and email on one line.
import { Image, Pressable, Text, View } from "react-native";
import { floor, stage, stageHeading } from "@autodeck/ui/tokens";
import { L } from "../lib/i18n";
import { metrics } from "../lib/metrics";
import { ProfilePhotoPicker } from "./ProfilePhotoPicker";

export function ProfileHero({ name, email, photoUrl, photoScope, onEdit }: { name: string; photoScope?: string; photoUrl?: string | null | undefined; email?: string | null | undefined; onEdit: () => void }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [photoUrl]);
  return (
    <View testID="profile-hero" style={{ flexDirection: "row", alignItems: "center", gap: 16, padding: 16, backgroundColor: stage.panel, borderColor: stage.line, borderWidth: 1, borderRadius: 16, minHeight: 48 }}>
      <View style={{ width: 48, height: 48 }}>
        <View style={{ overflow: "hidden", width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: stage.night, borderWidth: 2, borderColor: stage.ember }}>
          {photoUrl && !failed ? <Image accessibilityLabel="Your Google profile photo" source={{ uri: photoUrl }} onError={() => setFailed(true)} style={{ width: 48, height: 48 }} /> : <Text style={{ color: floor.onInk, fontSize: 16, fontWeight: "700" }}>{(name.trim()[0] ?? "A").toUpperCase()}</Text>}
        </View>
        <ProfilePhotoPicker scope={photoScope ?? JSON.stringify([name, email, photoUrl])} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: metrics.identityGap / 4 }}>
        <Text accessibilityRole="header" style={{ ...stageHeading, fontSize: 16, lineHeight: 20, color: stage.ink } as never}>{name}</Text>
        {/* A long address wraps; it is never cut. */}
        {email ? <Text style={{ color: stage.soft, fontSize: 12, lineHeight: 16 }}>{email}</Text> : null}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Edit name" onPress={onEdit} style={({ pressed }) => ({ minWidth: 44, minHeight: 44, alignItems: "flex-end", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
        <Text style={{ color: stage.word, fontSize: 14, fontWeight: "500" }}><L>Edit</L></Text>
      </Pressable>
    </View>
  );
}
