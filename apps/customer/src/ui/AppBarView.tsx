import { L } from "../lib/i18n";
import { FloatingObject } from "./FloatingObject";
import logoDay from '../../assets/brand/wordmark-light.png';
import logoNight from '../../assets/brand/wordmark-dark.png';
// One static header on every screen (owner, 3 Dec 2026): the AutoDeck wordmark on the left, Help and
// notifications on the right. The screen name is not repeated here; each page shows its own heading below.
// Inner screens add Back on a row under the header, so the header itself never moves.
import type { ReactNode } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";

/** Layout only. Home passes its own unread count and bell handler; every other screen uses AppBar. */
export function AppBarView({ title, onBack, onHelp, onBell, unread = 0, trailing, inlineBack = false }: { inlineBack?: boolean; title: string; onBack?: (() => void) | undefined; onHelp?: (() => void) | undefined; onBell?: (() => void) | undefined; unread?: number; trailing?: ReactNode }) {
  const { colors, name } = useExperienceTheme();
  return (
    <View style={{ gap: 4 }}>
      <View testID="app-bar" style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, minHeight: 46 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {onBack && inlineBack ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={{ minWidth: 44, height: 44, alignItems: "flex-start", justifyContent: "center" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><Text style={{ color: colors.textPrimary, fontSize: 28, lineHeight: 28, marginTop: -3 }}>{"\u2039"}</Text><Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: "600" }}><L>Back</L></Text></View>
          </Pressable>
        ) : null}
        <Image testID="app-bar-wordmark" accessibilityRole="header" accessibilityLabel="AutoDeck" source={name === "light" ? logoDay : logoNight} resizeMode="contain" style={{ width: 130, height: 19 }} />
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {onHelp ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Help & contact" onPress={onHelp} style={{ minWidth: 44, height: 46, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: colors.textPrimary, fontSize: 13, fontWeight: "500" }}><L>Help</L></Text>
            </Pressable>
          ) : null}
          {onBell ? (
            <Pressable accessibilityRole="button" accessibilityLabel={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"} onPress={onBell} style={{ width: 46, height: 46, alignItems: "center", justifyContent: "center" }}>
              <FloatingObject name="bell" size={20} />
              {unread > 0 ? <View style={{ position: "absolute", top: 11, right: 12, width: 9, height: 9, borderRadius: 5, backgroundColor: "#EC8638" }} /> : null}
            </Pressable>
          ) : null}
          {trailing}
        </View>
      </View>
      {onBack && !inlineBack ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={{ alignSelf: "flex-start", minHeight: 44, paddingRight: 12, alignItems: "flex-start", justifyContent: "center", backgroundColor:"transparent" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><Text style={{ color: colors.textPrimary, fontSize: 28, lineHeight: 28, marginTop: -3 }}>{"\u2039"}</Text><Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: "600" }}><L>Back</L></Text></View>
        </Pressable>
      ) : null}
    </View>
  );
}
