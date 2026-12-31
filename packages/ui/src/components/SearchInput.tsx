import { useState } from "react";
import { View, Text, TextInput as RNTextInput, TouchableOpacity, Platform } from "react-native";
import { Icon } from "../native/Icon.js";
import { colors, fieldLook } from "../tokens/colors.js";
import { floor } from "../tokens/floor.js";
import { spacing } from "../tokens/spacing.js";
import { radius } from "../tokens/radius.js";
import { typography } from "../tokens/typography.js";

export interface SearchInputProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
}

/** Pill-shaped search field with a clear button once text is entered. */
export function SearchInput({ value, onChangeText, placeholder = "Search", autoFocus }: SearchInputProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: colors.surfaceSunken,
        borderRadius: radius.full,
        paddingHorizontal: spacing.lg,
        height: fieldLook.white ? 48 : 44,
        ...(fieldLook.white ? { backgroundColor: "#FFFFFF", borderWidth: 1.5, borderColor: focused ? floor.ink : "#BCC2CB" } : {}),
      }}
    >
      <View style={{ marginRight: spacing.sm }}><Icon name="search" size={24} color={colors.textMuted} mono /></View>
      <RNTextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        autoFocus={autoFocus}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityLabel={placeholder}
        style={{ flex: 1, minWidth: 0, fontSize: Platform.OS === "web" ? Math.max(16, typography.body.fontSize) : typography.body.fontSize, color: colors.textPrimary, paddingVertical: 0, ...(Platform.OS === "web" && fieldLook.white ? ({ outlineStyle: "none" } as object) : {}) }}
      />
      {value.length > 0 && (
        <TouchableOpacity
          onPress={() => onChangeText("")}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Text style={{ color: colors.textMuted, fontSize: 16 }}>×</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
