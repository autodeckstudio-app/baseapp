// The bar at the bottom of a page that ends in one action: the price on the left, one black button on the right.
import { useEffect, type ReactNode } from "react";
import { Platform, Pressable, Text, View, type ViewStyle } from "react-native";
import { stage, stageHeading } from "@autodeck/ui/tokens";
import { coverNav } from "../lib/nav-scroll";
import { Ring, Rolling, SwapWords, mv } from "./touches";

const web = Platform.OS === "web";
const css = (o: object): ViewStyle => (web ? (o as ViewStyle) : {});

export interface DockAction { label: string; onPress: () => void; disabled?: boolean; /** Working on it: the button stays, a second tap does nothing. */ busy?: boolean; /** What it says meanwhile: "Booking". */ doing?: string; /** The step before this one just worked: a ring closes into a tick beside the words. */ done?: boolean }
export const DOCK_ROOM = 92;

/** The bar itself, for a page whose last step is not a price and a button: the message box. */
export function DockBar({ children, testID = "dock" }: { children: ReactNode; testID?: string | undefined }) {
  useEffect(coverNav, []);
  return <View testID={testID} style={{ position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 5, alignItems: "center", backgroundColor: `${stage.panel}F7`, ...css({ backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)" }), borderTopWidth: 1, borderTopColor: stage.line, paddingBottom: (web ? "env(safe-area-inset-bottom)" : 0) as unknown as number }}>
    <View style={{ width: "100%", maxWidth: 600, paddingHorizontal: 20, paddingVertical: 10, gap: 8 }}>{children}</View>
  </View>;
}
/** The black button at the end of the bar. */
export function DockButton({ label, onPress, disabled, busy, doing = "One moment", done }: DockAction) {
  const off = !!disabled || !!busy;
  return <Pressable {...mv("fade")} testID="dock-main" accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: off, busy: !!busy }} disabled={off} onPress={onPress} style={({ pressed }) => ({ height: 44, justifyContent: "center", paddingHorizontal: 20, borderRadius: 22, backgroundColor: stage.ink, opacity: disabled && !busy ? 0.5 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
    <SwapWords text={busy ? doing : label} style={{ fontSize: 14, fontWeight: "600", color: stage.onNight }} before={busy ? <Ring /> : done ? <Ring done /> : null} />
  </Pressable>;
}

/** It takes the navigation's place while the page is open. `note` is what has to be read before the button. */
export function Dock({ price, sub, note, main, other, testID }: { price: string | null; sub?: string | null; note?: ReactNode; main: DockAction; other?: DockAction | null; testID?: string | undefined }) {
  return <DockBar testID={testID}>
    {note}
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        {price ? <Rolling text={price} style={{ ...stageHeading, fontSize: 18, lineHeight: 23, color: stage.ink } as never} /> : null}
        {sub ? <Text numberOfLines={price ? 1 : 2} style={{ fontSize: 12, lineHeight: 16, color: stage.soft }}>{sub}</Text> : null}
      </View>
      {other ? <Pressable accessibilityRole="button" accessibilityLabel={other.label} accessibilityState={{ disabled: !!other.disabled || !!other.busy, busy: !!other.busy }} disabled={!!other.disabled || !!other.busy} onPress={other.onPress} style={({ pressed }) => ({ minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: 6, opacity: pressed ? 0.6 : 1 })}><Text style={{ fontSize: 14, fontWeight: "500", color: stage.ink }}>{other.busy ? "One moment" : other.label}</Text></Pressable> : null}
      <DockButton {...main} />
    </View>
  </DockBar>;
}
