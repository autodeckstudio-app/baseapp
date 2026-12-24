import { L } from "../lib/i18n";
import { FloatingObject } from "./FloatingObject";
import { Pressable, Text, View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { NavIcon } from "./NavIcon";

const FONT = "Inter, system-ui, sans-serif";

export function ListRow({ icon, title, detail, action, expanded, onPress, last }: { icon: "search" | "chat" | "profile"; title: string; detail: string; action?: string; expanded?: boolean; onPress: () => void; last?: boolean }) {
  const { colors, name } = useExperienceTheme();
  const tile = name === "light" ? "#E7EDF5" : "#29384C";
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={expanded === undefined ? undefined : {expanded}} onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 46, paddingVertical: 4, opacity: pressed ? 0.8 : 1, borderBottomWidth: last ? 0 : 1, borderBottomColor: "rgba(128,128,128,0.16)" })}>
      {title === "Your quotes" ? <FloatingObject name="document" size={32} /> : <NavIcon name={icon} color={colors.textSecondary} size={18} cut={tile} />}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontFamily: FONT, color: colors.textPrimary, fontSize: 14, lineHeight: 19, fontWeight: "600" }}>{title}</Text>
        <Text numberOfLines={1} style={{ fontFamily: FONT, color: colors.textSecondary, fontSize: 12, lineHeight: 16 }}>{detail}</Text>
      </View>
      {action === "Close" ? <Text style={{ fontFamily: FONT, fontSize: 12, color: colors.textSecondary }}><L>Close</L></Text> : <NavIcon name="proceed" size={14} color={colors.textTertiary} cut={tile} />}
    </Pressable>
  );
}
