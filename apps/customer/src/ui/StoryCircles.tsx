// Story tray on Home, Instagram style: a ring around each circle (orange until seen, then quiet), the title under it. Today first, then the five highlights.
import { Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import type { StoryGroup } from "../lib/story-service";
import { seenKeyOf } from "../lib/story-groups";
import { StoryCover } from "./StoryCover";
import { T } from "./kit";

// Same names as the service categories everywhere else in the app (UI audit item 18).
const STORY_LABEL: Record<string, string> = { Washing: "Wash", Detailing: "Detail", Protection: "Protect", Garage: "Repair", Modifications: "Mods" };

export function StoryCircles({ groups, seen, onOpen, gutter = 0 }: { groups: StoryGroup[]; seen: Set<string>; onOpen: (g: StoryGroup) => void; /** Side space inside the scroll, so the row runs to the screen edge. */ gutter?: number }) {
  const { colors } = useExperienceTheme();
  const shown = groups;
  const { width } = useWindowDimensions();
  const edge = Math.min(gutter, 16);
  const item = Math.max(48, Math.min(72, Math.floor((Math.min(600, width) - 2 * edge + 4) / Math.max(shown.length, 1)) - 4));
  const diameter = Math.min(64, item);
  if (shown.length === 0) return null;
  return (
    <ScrollView testID="home-stories" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, justifyContent: "center", gap: 4, paddingHorizontal: edge, paddingVertical: 4 }}>
      {shown.map((g) => {
        const ring = !g.live || seen.has(seenKeyOf(g)) ? colors.borderSubtle : colors.accent;
        const name = STORY_LABEL[g.title] ?? g.title;
        return (
          <Pressable
            key={g.key}
            accessibilityRole="button"
            disabled={!g.items.length}
            accessibilityState={{ disabled: !g.items.length }}
            accessibilityHint={g.items.length ? "Opens full-screen stories. Tap the sides to move, hold to pause, swipe down to close." : "No stories yet. Category thumbnail only."}
            accessibilityLabel={`${name}, ${g.items.length} ${g.items.length === 1 ? "story" : "stories"}`}
            onPress={() => { if (g.items.length) onOpen(g); }}
            style={{ width: item, flexShrink: 0, minHeight: 44, alignItems: "center", gap: 4 }}
          >
            <View style={{ width: diameter, height: diameter, borderRadius: 9999, borderWidth: 2, borderColor: ring, padding: 4 }}>
              <View style={{ flex: 1, borderRadius: 9999, overflow: "hidden", backgroundColor: colors.accentHaze, alignItems: "center", justifyContent: "center" }}>
                <StoryCover key={`${g.key}:${g.cover ?? g.items[g.items.length - 1]?.id}`} group={g} />
              </View>
            </View>
            <T role="caption" tone="secondary" numberOfLines={1}>{name}</T>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
