import { useLang } from "../lib/language";
import { View, Text, Pressable } from "react-native";
import { useRouter, useSegments } from "expo-router";
import { VIEW_GROUPS, type ViewGroup } from "../lib/screen-views";
import { colors, phoneFont } from "@autodeck/ui";
import { BackButton } from "./BackButton";
import { studioBackFallback } from "../lib/back-nav";

// The photo lives on the tab scene itself (veiled to the palette), so pages draw no backdrop of their own.
export function CanvasBackdrop() {
  return null;
}

// Eyebrow plus a big bold heading (Studio board), in the palette's own text colours so it reads in day and night.
// Every screen that is not a tab root gets Back above the title (lib/back-nav.ts holds the rule).
export function CanvasTitle({ eyebrow, title, views }: { eyebrow?: string; title: string; views?: { group: ViewGroup; current: string } }) {
  const { t } = useLang();
  const fallback = studioBackFallback(useSegments() as string[]);
  return (
    <View style={{ minHeight: phoneFont(104, 72), justifyContent: "flex-end", marginBottom: 8 }}>
      {fallback ? <View style={{ alignSelf: "flex-start" }}><BackButton fallback={fallback} /></View> : null}
      {eyebrow ? (
        <Text style={{ fontSize: 13, fontWeight: "600", color: colors.textMuted }}>{t(eyebrow)}</Text>
      ) : null}
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: "Montserrat, Inter, system-ui, sans-serif", fontSize: phoneFont(44, 34), lineHeight: phoneFont(48, 38), fontWeight: "700", letterSpacing: phoneFont(-1.6, -1.2), color: colors.textPrimary }}>{t(title)}</Text>
      {views ? <ViewSwitch group={views.group} current={views.current} /> : null}
    </View>
  );
}

/** Two merged screens as one: a small switch under the title. Replaces the screen, so Back still leaves the pair. */
export function ViewSwitch({ group, current }: { group: ViewGroup; current: string }) {
  const router = useRouter();
  const { t } = useLang();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", alignSelf: "flex-start", gap: 4, padding: 4, marginTop: 12, borderRadius: 14, backgroundColor: "rgba(20,22,26,0.06)" }}>
      {VIEW_GROUPS[group].map((v) => {
        const on = v.route === current;
        return (
          <Pressable key={v.route} accessibilityRole="tab" accessibilityLabel={t(v.label)} accessibilityState={{ selected: on }} onPress={() => { if (!on) router.replace(v.route as never); }}
            style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 10, justifyContent: "center", backgroundColor: on ? "rgba(255,255,255,1)" : "transparent", ...(on ? { shadowColor: "rgba(20,22,26,1)", shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } } : {}) }}>
            <Text style={{ fontSize: 14, fontWeight: "600", color: on ? colors.textPrimary : colors.textMuted }}>{t(v.label)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
