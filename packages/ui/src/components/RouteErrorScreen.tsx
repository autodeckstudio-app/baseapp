import { Text, View } from "react-native";
import { colors } from "../tokens/colors.js";
import { spacing } from "../tokens/spacing.js";
import { typography } from "../tokens/typography.js";
import { Button } from "./Button.js";

export interface RouteErrorScreenProps {
  /** Reload the page: the usual fix when the build changed under an open page. */
  onReload: () => void;
  /** Render the route again without a reload, for a crash that is not about a missing chunk. */
  onRetry?: () => void;
}

/** Shown instead of a blank screen when a route cannot open. */
export function RouteErrorScreen({ onReload, onRetry }: RouteErrorScreenProps) {
  return (
    <View accessibilityRole="alert" style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: spacing.sm }}>
      <Text style={{ ...typography.title, color: colors.textPrimary, textAlign: "center" }}>This page did not open</Text>
      <Text style={{ ...typography.caption, color: colors.textMuted, textAlign: "center", maxWidth: 320, marginBottom: spacing.md }}>
        Reload to get the latest version of the app. Nothing you saved is lost.
      </Text>
      <Button label="Reload" onPress={onReload} variant="primary" size="md" fullWidth={false} />
      {onRetry ? <Button label="Try again" onPress={onRetry} variant="secondary" size="md" fullWidth={false} /> : null}
    </View>
  );
}
