// One bar on every page, on the dark studio: the AutoDeck wordmark on a main tab, Back on every inner page,
// then the bell and the store bag on the right. The page's own name sits under it, never in it.
import type { ReactNode } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { stage } from "@autodeck/ui/tokens";
import wordmark from "../../assets/brand/wordmark-dark.png";
import { L } from "../lib/i18n";
import { NavIcon } from "./NavIcon";

const target = { minWidth: 44, height: 44, alignItems: "center", justifyContent: "center" } as const;

/** Layout only. AppBar fills in the bell, the unread mark and the bag. */
export function AppBarView({ onBack, onHelp, onBell, onBag, unread = 0, trailing }: { onBack?: (() => void) | undefined; onHelp?: (() => void) | undefined; onBell?: (() => void) | undefined; onBag?: (() => void) | undefined; unread?: number; trailing?: ReactNode }) {
  return <View testID="app-bar" style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, height: 60 }}>
    {onBack ? <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={{ minHeight: 44, minWidth: 44, marginLeft: -7, flexDirection: "row", alignItems: "center", gap: 6 }}>
      <NavIcon name="back" size={22} color={stage.onNight} cut={stage.night} /><Text style={{ color: stage.onNight, fontSize: 14, fontWeight: "600" }}><L>Back</L></Text>
    </Pressable> : <Image testID="app-bar-wordmark" accessibilityLabel="AutoDeck" source={wordmark} resizeMode="contain" style={{ width: 112, height: 16 }} />}
    <View style={{ flexDirection: "row", alignItems: "center", marginRight: -11 }}>
      {trailing}
      {onHelp ? <Pressable accessibilityRole="button" accessibilityLabel="Help & contact" onPress={onHelp} style={{ ...target, paddingRight: 11 }}><Text style={{ color: stage.onNight, fontSize: 14, fontWeight: "600" }}><L>Help</L></Text></Pressable> : null}
      {onBell ? <Pressable accessibilityRole="button" accessibilityLabel={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"} onPress={onBell} style={target}>
        <NavIcon name="bell" size={22} color={stage.onNight} cut={stage.night} />
        {unread > 0 ? <View style={{ position: "absolute", top: 10, right: 11, width: 9, height: 9, borderRadius: 5, backgroundColor: stage.ember, borderWidth: 1.5, borderColor: stage.night }} /> : null}
      </Pressable> : null}
      {onBag ? <Pressable accessibilityRole="button" accessibilityLabel="Store" onPress={onBag} style={target}><NavIcon name="bag" size={22} color={stage.onNight} cut={stage.night} /></Pressable> : null}
    </View>
  </View>;
}
