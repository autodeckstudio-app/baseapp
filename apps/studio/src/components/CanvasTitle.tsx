import { View, Text } from "react-native";
import { useSegments } from "expo-router";
import { colors, phoneFont } from "@autodeck/ui";
import { BackButton } from "./BackButton";
import { studioBackFallback } from "../lib/back-nav";

// The photo lives on the tab scene itself (veiled to the palette), so pages draw no backdrop of their own.
export function CanvasBackdrop() {
  return null;
}

// Eyebrow plus a big bold heading (Studio board), in the palette's own text colours so it reads in day and night.
// Every screen that is not a tab root gets Back above the title (lib/back-nav.ts holds the rule).
export function CanvasTitle({ eyebrow, title }: { eyebrow?: string; title: string }) {
  const fallback = studioBackFallback(useSegments() as string[]);
  return (
    <View style={{ minHeight: phoneFont(104, 72), justifyContent: "flex-end", marginBottom: 8 }}>
      {fallback ? <View style={{ alignSelf: "flex-start" }}><BackButton fallback={fallback} /></View> : null}
      {eyebrow ? (
        <Text style={{ fontSize: 13, fontWeight: "600", color: colors.textMuted }}>{eyebrow}</Text>
      ) : null}
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: "Montserrat, Inter, system-ui, sans-serif", fontSize: phoneFont(44, 34), lineHeight: phoneFont(48, 38), fontWeight: "700", letterSpacing: phoneFont(-1.6, -1.2), color: colors.textPrimary }}>{title}</Text>
    </View>
  );
}
