// Change the car without leaving the page: a small sheet with the customer's cars. A tap picks the car,
// saves it for every page and closes. Adding a car is the only step that opens another page.
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import type { Vehicle } from "@autodeck/core";
import { glassPane, useExperienceTheme } from "@autodeck/ui/native";
import { dragDown } from "@autodeck/ui/web";
import { mark } from "./touches";
import { L } from "../lib/i18n";
import { CarMark } from "./CarMark";
import { formatPlate } from "./kit";

export function CarPicker({ visible, cars, selectedId, onPick, onAdd, onClose }: { visible: boolean; cars: Vehicle[]; selectedId: string | null; onPick: (id: string) => void; onAdd: () => void; onClose: () => void }) {
  const { colors } = useExperienceTheme();
  if (!visible) return null;
  return <Modal visible transparent animationType="fade" onRequestClose={onClose}>
    <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(40,50,66,.34)" }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close car list" onPress={onClose} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
      <View ref={dragDown} testID="car-picker" accessibilityViewIsModal style={{ width: "100%", maxWidth: 560, maxHeight: "80%", alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, ...glassPane(), borderBottomWidth: 0, padding: 16, paddingBottom: 32, gap: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text accessibilityRole="header" style={{ fontSize: 16, lineHeight: 20, fontWeight: "700", letterSpacing: -0.4, color: colors.textPrimary }}><L>Which car?</L></Text>
          <Pressable {...mark("close")} accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ minWidth: 44, minHeight: 44, alignItems: "flex-end", justifyContent: "center" }}><Text style={{ fontSize: 14, fontWeight: "500", color: colors.textSecondary }}><L>Close</L></Text></Pressable>
        </View>
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
          {cars.map((v) => {
            const on = v.id === selectedId, name = [v.make, v.model].filter(Boolean).join(" ") || "Car";
            return <Pressable key={v.id} accessibilityRole="radio" accessibilityLabel={`${name}, ${formatPlate(v.registrationNumber)}`} aria-checked={on} accessibilityState={{ checked: on }} onPress={() => { onPick(v.id); onClose(); }}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 64, padding: 8, borderRadius: 16, borderWidth: 2, borderColor: on ? colors.accent : colors.borderSubtle, backgroundColor: colors.surface, opacity: pressed ? 0.8 : 1 })}>
              <CarMark car={v} />
              <View style={{ flex: 1, minWidth: 0, gap: 0 }}>
                <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: "600", color: colors.textPrimary }}>{name}</Text>
                <Text numberOfLines={1} style={{ fontSize: 14, color: colors.textSecondary }}>{formatPlate(v.registrationNumber)}</Text>
              </View>
              {on ? <Text style={{ fontSize: 14, fontWeight: "600", color: colors.accentStrong, paddingRight: 8 }}><L>Selected</L></Text> : null}
            </Pressable>;
          })}
        </ScrollView>
        <Pressable testID="car-picker-add" accessibilityRole="button" accessibilityLabel="Add a car" onPress={() => { onClose(); onAdd(); }} style={({ pressed }) => ({ minHeight: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.borderSubtle, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
          <Text style={{ fontSize: 14, fontWeight: "600", color: colors.textPrimary }}><L>Add a car</L></Text>
        </Pressable>
      </View>
    </View>
  </Modal>;
}
