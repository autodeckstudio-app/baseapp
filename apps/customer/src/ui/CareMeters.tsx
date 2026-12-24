// How the car is doing: shine, protection and health as three light tubes. Used on Home and My cars.
import { Pressable, Text, View } from "react-native";
import { stage } from "@autodeck/ui/tokens";
import type { CareRing } from "../lib/home-care";
import { L } from "../lib/i18n";
import { Section, Tube, panelBox } from "./floor";

export function CareMeters({ care, onPress, testID }: { care: CareRing[]; onPress: (key: CareRing["key"]) => void; testID?: string }) {
  return <Section name="How it is doing" {...(testID ? { testID } : {})}>
    <View style={{ ...panelBox, paddingHorizontal: 12, paddingVertical: 6 }}>
      {care.map((c) => <Pressable key={c.key} accessibilityRole="button" accessibilityLabel={`${c.label}: ${c.detail}`} onPress={() => onPress(c.key)} style={({ pressed }) => ({ minHeight: 46, justifyContent: "center", gap: 6, opacity: pressed ? 0.7 : 1 })}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
          <Text style={{ fontSize: 14, fontWeight: "500", color: stage.ink }}><L>{c.label}</L></Text>
          <Text numberOfLines={1} style={{ fontSize: 13, color: stage.soft }}>{c.detail}</Text>
        </View>
        <Tube value={c.value} />
      </Pressable>)}
    </View>
  </Section>;
}
