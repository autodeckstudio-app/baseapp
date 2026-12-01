import { View, Text, TextInput as RNTextInput, TouchableOpacity, Platform, Image } from "react-native";
import { iconInner } from "../theme/icons.js";
import { colors } from "../tokens/colors.js";
import { spacing } from "../tokens/spacing.js";
import { radius } from "../tokens/radius.js";
import { typography } from "../tokens/typography.js";

export interface SearchInputProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
}

const searchSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${colors.textMuted}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${iconInner("search")}</svg>`;

/** Pill-shaped search field with a clear button once text is entered. */
export function SearchInput({ value, onChangeText, placeholder = "Search", autoFocus }: SearchInputProps) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: colors.surfaceSunken,
        borderRadius: radius.full,
        paddingHorizontal: spacing.md,
        height: 44,
      }}
    >
      {/* Line search icon from the shared set (was a small text glyph). */}
      <Image accessibilityElementsHidden source={{ uri: `data:image/svg+xml;utf8,${encodeURIComponent(searchSvg)}` }} style={{ width: 18, height: 18, marginRight: spacing.xs }} />
      <RNTextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        autoFocus={autoFocus}
        accessibilityLabel={placeholder}
        style={{ flex: 1, fontSize: Platform.OS === "web" ? Math.max(16, typography.body.fontSize) : typography.body.fontSize, color: colors.textPrimary, paddingVertical: 0 }}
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
