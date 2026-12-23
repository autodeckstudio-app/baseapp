import { View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { T } from "./kit";
/** Informational progress only. Navigation and business state stay with the route. */
export function JourneySteps({ labels, current }: { labels: string[]; current: number }) {
  const { colors, name } = useExperienceTheme();
  return <View accessibilityLabel={`Step ${current + 1} of ${labels.length}: ${labels[current]}`} style={{ flexDirection: "row", gap: 8, paddingVertical: 0 }}>{labels.map((label, i) => <View key={label} style={{ flex: 1, minWidth: 0, gap: 6 }}><View style={{ height: 3, borderRadius: 2, backgroundColor: i <= current ? colors.textPrimary : colors.borderSubtle }} /><T role="caption" numberOfLines={1} tone={i === current ? "primary" : "secondary"}>{`${i + 1}. ${label}`}</T></View>)}</View>;
}
