// How the car is doing: shine, protection and health as three light tubes. Used on Home and My cars.
import { Pressable, Text, View } from "react-native";
import { stage } from "@autodeck/ui/tokens";
import type { CareRing } from "../lib/home-care";
import { L } from "../lib/i18n";
import { Section, Tube, panelBox } from "./floor";

export function CareMeters({ care, onPress, testID }: { care: CareRing[]; onPress: (key: CareRing["key"]) => void; testID?: string }) {
  return <Section name="How it is doing" {...(testID ? { testID } : {})}>
    <View style={{ ...panelBox, paddingHorizontal: 16, paddingVertical: 8 }}>
      {care.map((c) => <Pressable key={c.key} accessibilityRole="button" accessibilityLabel={`${c.label}: ${c.detail}`} onPress={() => onPress(c.key)} style={({ pressed }) => ({ minHeight: 48, justifyContent: "center", gap: 8, opacity: pressed ? 0.7 : 1 })}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
          <Text style={{ fontSize: 14, fontWeight: "500", color: stage.ink }}><L>{c.label}</L></Text>
          <Text numberOfLines={1} style={{ fontSize: 14, color: stage.soft }}>{c.detail}</Text>
        </View>
        <Tube value={c.value} />
      </Pressable>)}
    </View>
  </Section>;
}
