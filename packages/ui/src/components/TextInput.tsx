import { useState } from "react";
import {
  View,
  Platform,
  Text,
  TextInput as RNTextInput,
  type TextInputProps as RNTextInputProps,
} from "react-native";
import { useLang } from "../language/index.js";
import { colors, fieldLook } from "../tokens/colors.js";
import { floor } from "../tokens/floor.js";
import { spacing } from "../tokens/spacing.js";
import { radius } from "../tokens/radius.js";
import { typography } from "../tokens/typography.js";

export interface TextInputProps extends Omit<RNTextInputProps, "style"> {
  label?: string;
  error?: string | null;
  helperText?: string;
}

/** Labelled text field with a focus state and inline error message. */
export function TextInput({ label, error, helperText, onFocus, onBlur, ...rest }: TextInputProps) {
  const { t } = useLang();
  const [focused, setFocused] = useState(false);
  const hasError = Boolean(error);
  const white = fieldLook.white;

  return (
    <View style={{ marginBottom: white ? spacing.sm : spacing.md }}>
      {label && (
        <Text style={{ ...typography.captionMedium, color: white ? floor.ink : colors.textSecondary, marginBottom: white ? 6 : spacing.xs }}>
          {t(label)}
        </Text>
      )}
      <RNTextInput
        placeholderTextColor={colors.textMuted}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={{
          borderWidth: 1.5,
          borderColor: hasError ? colors.error : focused ? (white ? floor.ink : colors.accent) : white ? "#BCC2CB" : "transparent",
          borderRadius: radius.md,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm + 4,
          // 16px on web: iOS Safari zooms the page on focus when a field is smaller, and does not zoom back.
          fontSize: Platform.OS === "web" ? Math.max(16, typography.body.fontSize) : typography.body.fontSize,
          color: colors.textPrimary,
          backgroundColor: white ? "#FFFFFF" : colors.surfaceSunken,
          minHeight: white ? 52 : 44,
          ...(Platform.OS === "web" ? ({ boxShadow: white ? "none" : "inset 2px 3px 6px rgba(40,30,60,0.10), inset -1px -1px 3px rgba(255,255,255,0.9)", outlineStyle: "none" } as object) : {}),
        }}
        accessibilityLabel={label ? t(label) : undefined}
        {...rest}
      />
      {hasError ? (
        <Text style={{ ...typography.caption, color: colors.error, marginTop: spacing.xs }}>{error}</Text>
      ) : helperText ? (
        <Text style={{ ...typography.caption, color: colors.textMuted, marginTop: spacing.xs }}>{helperText}</Text>
      ) : null}
    </View>
  );
}
