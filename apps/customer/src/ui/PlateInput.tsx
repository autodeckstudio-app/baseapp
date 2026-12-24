import { Text, TextInput, View } from "react-native";
import { plateColors } from "@autodeck/ui/tokens";
import { T } from "./kit";

/** Number plate entry drawn like a real Indian plate: blue IND strip on the left, big black letters on white. */
export function PlateInput({ label, value, onChangeText, onBlur, error, maxLength }: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  onBlur?: () => void;
  error?: string | undefined;
  maxLength?: number;
}) {
  return (
    <View style={{ gap: 8 }}>
      <T role="caption" style={{ fontSize: 14, lineHeight: 19, fontWeight: "600" }}>Number plate</T>
      <View style={{ flexDirection: "row", alignItems: "stretch", backgroundColor: plateColors.plate, borderWidth: 2, borderColor: plateColors.edge, borderRadius: 10, overflow: "hidden", minHeight: 64 }}>
        <View style={{ width: 34, backgroundColor: plateColors.strip, alignItems: "center", justifyContent: "flex-end", paddingBottom: 8 }}>
          <Text style={{ color: plateColors.stripInk, fontSize: 11, fontWeight: "700" }}>IND</Text>
        </View>
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          onBlur={onBlur}
          placeholder="GJ 01 AB 1234"
          placeholderTextColor={plateColors.hint}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={maxLength}
          style={{ flex: 1, minWidth: 0, textAlign: "center", fontSize: 20, fontWeight: "700", letterSpacing: 2, color: plateColors.ink, paddingVertical: 14, paddingHorizontal: 8 }}
        />
      </View>
      {error ? <T role="caption" tone="danger">{error}</T> : null}
    </View>
  );
}
