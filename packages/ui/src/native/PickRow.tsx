import { Platform, Pressable, ScrollView, Text, View } from "react-native";

export interface PickOption { value: string; label?: string; /** A round colour sample before the words (car colours). */ dot?: string }

/** Never a real answer, so a car can still be called anything. */
const OTHER = "\u0000other";

/**
 * One sideways row of pills to pick from, used in every app wherever typing can
 * be a tap: car brands, models, colours, days. The picked one is black.
 */
export function PickRow({ options, value, onPick, label, wrap = false, onOther }: { options: PickOption[]; value: string; onPick: (value: string) => void; /** Read out for the group. */ label: string; /** Wrap onto lines instead of scrolling. */ wrap?: boolean; /** Adds "Other" at the end: the answer is not here, let me type it. */ onOther?: () => void }) {
  if (!options.length) return null;
  const pills = [...options, ...(onOther ? [{ value: OTHER, label: "Other" }] : [])].map((o: PickOption) => {
    const on = o.value.toLowerCase() === value.trim().toLowerCase();
    return (
      <Pressable key={o.value} accessibilityRole="radio" aria-checked={on} accessibilityState={{ checked: on }} accessibilityLabel={o.label ?? o.value} onPress={() => (o.value === OTHER ? onOther?.() : onPick(o.value))} style={({ pressed }) => ({ minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 15, borderRadius: 22, borderWidth: 1, borderColor: on ? "#17191D" : "#CFD5DD", backgroundColor: on ? "#17191D" : "#FCFDFE", opacity: pressed ? 0.7 : 1, ...(Platform.OS === "web" ? ({ transitionProperty: "background-color, border-color, opacity", transitionDuration: ".14s", transitionTimingFunction: "ease-out" } as object) : {}) })}>
        {o.dot ? <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 1, borderColor: on ? "rgba(255,255,255,0.5)" : "rgba(23,25,29,0.18)", backgroundColor: o.dot }} /> : null}
        <Text numberOfLines={1} style={{ fontSize: 14, lineHeight: 18, fontWeight: "600", color: on ? "#FFFFFF" : "#17191D" }}>{o.label ?? o.value}</Text>
      </Pressable>
    );
  });
  if (wrap) return <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{pills}</View>;
  return <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup" accessibilityLabel={label} contentContainerStyle={{ gap: 8 }}>{pills}</ScrollView>;
}
