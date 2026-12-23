import { useEffect, useState } from "react";
// The You page opens with the customer: photo, name and email on one line, over the studio at night.
import { Image, Pressable, Text, View } from "react-native";
import { floor } from "@autodeck/ui/tokens";
import { L } from "../lib/i18n";
import { metrics } from "../lib/metrics";
import { pageScenes } from "../lib/page-scenes";
import { useReduceMotion } from "../lib/reduce-motion";
import { FilmCard, SOFT_WHITE } from "./film";
import { ProfilePhotoPicker } from "./ProfilePhotoPicker";

export function ProfileHero({ name, email, photoUrl, photoScope, onEdit }: { name: string; photoScope?: string; photoUrl?: string | null | undefined; email?: string | null | undefined; onEdit: () => void }) {
  const moving = !useReduceMotion();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [photoUrl]);
  return (
    <FilmCard testID="profile-hero" image={pageScenes.you.image} height={196} moving={moving} enter>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 72, height: 72 }}>
          <View style={{ overflow: "hidden", width: 72, height: 72, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: floor.ink, borderWidth: 1, borderColor: "rgba(255,255,255,.3)" }}>
            {photoUrl && !failed ? <Image accessibilityLabel="Your Google profile photo" source={{ uri: photoUrl }} onError={() => setFailed(true)} style={{ width: 72, height: 72 }} /> : <Text style={{ color: floor.onInk, fontSize: 24, fontWeight: "800" }}>{(name.trim()[0] ?? "A").toUpperCase()}</Text>}
          </View>
          <ProfilePhotoPicker scope={photoScope ?? JSON.stringify([name, email, photoUrl])} />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Edit name" onPress={onEdit} style={({ pressed }) => ({ flex: 1, minWidth: 0, minHeight: 44, justifyContent: "center", gap: metrics.identityGap / 4, opacity: pressed ? 0.7 : 1 })}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Text accessibilityRole="header" style={{ flexShrink: 1, color: floor.onInk, fontSize: 18, lineHeight: 23, fontWeight: "800", letterSpacing: -0.4 }}>{name}</Text>
            <Text style={{ color: SOFT_WHITE, fontSize: 13, fontWeight: "600", textDecorationLine: "underline" }}><L>Edit</L></Text>
          </View>
          {/* A long address shrinks a little and then wraps; it is never cut. */}
          {email ? <Text style={{ color: SOFT_WHITE, fontSize: email.length > 26 ? 12 : 13, lineHeight: 18 }}>{email}</Text> : null}
        </Pressable>
      </View>
    </FilmCard>
  );
}
