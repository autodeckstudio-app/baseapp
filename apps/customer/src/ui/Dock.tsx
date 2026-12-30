// The bar at the bottom of a page that ends in one action: the price on the left, one black button on the right.
// It sits over the navigation, which stays in reach. Only a step (booking, paying, adding a car) takes the whole edge.
import { useCallback, useContext, type ReactNode } from "react";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { customerSurface } from "../lib/customer-surface";
import { Platform, Pressable, Text, View, type ViewStyle } from "react-native";
import { stage, stageHeading } from "@autodeck/ui/tokens";
import { useFocusEffect } from "expo-router";
import { NAV_ROOM, coverNav } from "../lib/nav-scroll";
import { Ring, Rolling, SwapWords, mv } from "./touches";

const web = Platform.OS === "web";
const css = (o: object): ViewStyle => (web ? (o as ViewStyle) : {});

export interface DockAction { label: string; onPress: () => void; disabled?: boolean; /** Working on it: the button stays, a second tap does nothing. */ busy?: boolean; /** What it says meanwhile: "Booking". */ doing?: string; /** The step before this one just worked: a ring closes into a tick beside the words. */ done?: boolean }
export const STEP_ROOM = 92;
export const DOCK_ROOM = STEP_ROOM + NAV_ROOM;

/** The bar itself, for a page whose last step is not a price and a button: the message box. */
export function DockBar({ children, testID = "dock", step = false }: { children: ReactNode; testID?: string | undefined; step?: boolean | undefined }) {
  // Pages stay in the app while another is open, so this follows the open page, not the bar's life.
  useFocusEffect(useCallback(() => (step ? coverNav() : undefined), [step]));
  const safeInsets = useContext(SafeAreaInsetsContext);
  return <View testID={testID} style={{ position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 5, alignItems: "center", backgroundColor: `${customerSurface.panel}F7`, ...css({ backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)" }), borderTopWidth: 1, borderTopColor: stage.line, paddingBottom: (web ? `calc(${step ? 0 : NAV_ROOM}px + env(safe-area-inset-bottom))` : (step ? 0 : NAV_ROOM) + (safeInsets?.bottom ?? 0)) as unknown as number }}>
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

/** `step`: one step of booking, paying or adding, so the navigation makes way. `note` is what has to be read before the button. */
export function Dock({ price, sub, note, main, other, testID, step }: { price: string | null; sub?: string | null; note?: ReactNode; main: DockAction; other?: DockAction | null; testID?: string | undefined; step?: boolean | undefined }) {
  return <DockBar testID={testID} step={step}>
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
