// The search icon, opened into a bar on the dark studio. The cross clears the words first, then folds it back and leaves.
import { useContext, useState } from "react";
import { Platform, Pressable, TextInput, View } from "react-native";
import { stage } from "@autodeck/ui/tokens";
import { NavIcon } from "./NavIcon";
import { FreshPage, mv } from "./touches";

export function SearchBar({ label, value, onChange, placeholder, onClose }: { label: string; value: string; onChange: (v: string) => void; placeholder: string; onClose: () => void }) {
  const fresh = useContext(FreshPage), [closing, setClosing] = useState(false);
  const close = () => {
    if (value) { onChange(""); return; }
    if (closing) return;
    setClosing(true);
    setTimeout(onClose, Platform.OS === "web" ? 200 : 0);
  };
  return <View {...(closing ? mv("open", { close: "1" }) : fresh ? mv("open") : {})} style={{ height: 46, borderRadius: 24, flexDirection: "row", alignItems: "center", paddingLeft: 17, backgroundColor: stage.chip, borderWidth: 1, borderColor: stage.chipEdge }}>
    <TextInput autoFocus={fresh} accessibilityLabel={label} value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={stage.dimOnNight} autoCapitalize="none" autoCorrect={false} maxLength={60} returnKeyType="search"
      style={{ flex: 1, minWidth: 0, height: 46, fontSize: 16, color: stage.onNight, ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : {}) }} />
    <Pressable accessibilityRole="button" accessibilityLabel={value ? "Clear" : "Close search"} onPress={close} style={{ width: 46, height: 46, alignItems: "center", justifyContent: "center" }}><NavIcon name="close" size={20} color={stage.onNight} cut={stage.night} /></Pressable>
  </View>;
}
