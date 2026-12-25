import { Linking, Pressable, Text, View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { CAR_CREDIT } from "@autodeck/ui/web";
import { CREDITS_URL, PRIVACY_POLICY_URL, TERMS_URL } from "../lib/studio-info";

export const LINK_ON_DARK = "#CDCBC8";
/** Privacy policy and Terms links. Each one stays hidden until its address is set in studio-info.ts. */
export function LegalLinks({ onDark = false, credit: showCredit = true }: { onDark?: boolean; credit?: boolean }) {
  const { colors } = useExperienceTheme();
  const items = [["Privacy policy", PRIVACY_POLICY_URL], ["Terms", TERMS_URL]].filter(([, u]) => !!u) as [string, string][];
  const credit = !showCredit ? null : <Text accessibilityRole="link" onPress={() => void Linking.openURL(CREDITS_URL)} style={{ color: onDark ? "#A9A7A4" : colors.textSecondary, fontSize: 11, textAlign: "center", opacity: 0.8 }}>{CAR_CREDIT}</Text>;
  if (items.length === 0) return credit ? <View style={{ paddingVertical: 8 }}>{credit}</View> : null;
  return (
    <View style={{ gap: 4 }}><View style={{ flexDirection: "row", justifyContent: "center", gap: 20, paddingVertical: 8 }}>
      {items.map(([label, url]) => (
        <Pressable key={label} accessibilityRole="link" onPress={() => void Linking.openURL(url)} style={{ minHeight: 44, justifyContent: "center" }}>
          <Text style={{ color: onDark ? LINK_ON_DARK : colors.textSecondary, fontSize: 13, textDecorationLine: "underline" }}>{label}</Text>
        </Pressable>
      ))}
    </View>{credit}</View>
  );
}
