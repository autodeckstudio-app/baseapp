import { Linking, Pressable, Text, View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { SectionTitle } from "./service-detail-sections";
import { STUDIO_INFO } from "../lib/studio-info";

/** Quiet ways to reach the studio during a visit: call, WhatsApp, or the help page. Text pills, never a second black button. */
export function NeedAnything({ onHelp, onProblem, note }: { onHelp: () => void; onProblem?: () => void; note?: string }) {
  const { colors } = useExperienceTheme();
  const pill = (label: string, onPress: () => void) => (
    <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: colors.borderSubtle, backgroundColor: colors.surface, justifyContent: "center" }}>
      <Text style={{ color: colors.textPrimary, fontSize: 14, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
  return (
    <View testID="need-anything" style={{ gap: 12 }}>
      <SectionTitle title="Need anything?" />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {pill("Call the studio", () => void Linking.openURL(`tel:${STUDIO_INFO.phone}`))}
        {pill("WhatsApp", () => void Linking.openURL(`https://wa.me/${STUDIO_INFO.whatsapp}`))}
        {pill("Help", onHelp)}
        {onProblem ? pill("Report a problem", onProblem) : null}
      </View>
      {note ? <Text style={{ color: colors.textSecondary, fontSize: 12, lineHeight: 17 }}>{note}</Text> : null}
    </View>
  );
}
