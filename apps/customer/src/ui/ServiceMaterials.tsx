// The five kinds of care, each as the material it is about, with its lowest real price.
import { Platform, Pressable, Text, View, type ViewStyle } from "react-native";
import { stage, stageArt } from "@autodeck/ui/tokens";
import { L } from "../lib/i18n";
import { GarageArt } from "./GarageArt";
import type { Material } from "./floor";
import type { FloatingObjectName } from "./FloatingObject";
import type { AreaKey } from "../lib/services-area";

type Priced = { area: AreaKey; price: string };
/** The approved order. `label` is the full name read out by screen readers. */
const HOMES: Array<{ key: string; label: string; word: string; area: AreaKey; object: FloatingObjectName; material: Material }> = [
  { key: "washing", label: "Wash & care", word: "Wash", area: "wash", object: "wash", material: "water" },
  { key: "paint", label: "Protection", word: "Protect", area: "protect", object: "ceramic", material: "lacquer" },
  { key: "detailing", label: "Detailing", word: "Detail", area: "detail", object: "surface", material: "foam" },
  { key: "garage", label: "Repair", word: "Repair", area: "repair", object: "tools", material: "steel" },
  { key: "modifications", label: "Modifications", word: "Modifications", area: "modifications", object: "layers", material: "film" },
];
const rupeeValue = (s: string) => { const n = Number(s.replace(/[^0-9]/g, "")); return s.includes("\u20b9") && n > 0 ? n : null; };
/** The lowest real price in an area, or null. Quote-only services never set a "from" price. */
export function fromPrice(services: Priced[], area: AreaKey): string | null {
  let best: { n: number; text: string } | null = null;
  for (const s of services) { if (s.area !== area) continue; const n = rupeeValue(s.price); if (n !== null && (!best || n < best.n)) best = { n, text: s.price.replace(/^From /, "") }; }
  return best ? `from ${best.text}` : null;
}

export function ServiceMaterials({ services, onCategory }: { services: Priced[]; onCategory: (key: string) => void }) {
  return <View testID="home-service-shortcuts" style={{ gap: 8 }}>
    {[HOMES.slice(0, 3), HOMES.slice(3)].map((row, r) => (
      <View key={r} style={{ flexDirection: "row", gap: 8 }}>
        {row.map(h => {
          const line = fromPrice(services, h.area);
          return <Pressable key={h.key} testID={`bay-${h.key}`} accessibilityRole="button"
            accessibilityLabel={h.label} accessibilityHint={line ?? "Price after a look"} onPress={() => onCategory(h.key)}
            style={({ pressed }) => ({
              flex: 1, minWidth: 0, alignItems: "center", paddingVertical: 8, overflow: "hidden",
              borderRadius: 16, backgroundColor: stage.panel, borderWidth: 1,
              borderColor: pressed ? stage.ember : stage.line,
              ...(Platform.OS === "web" ? { backgroundImage: stageArt[h.material], boxShadow: stageArt.tileEdge } as ViewStyle : {}),
            })}>
            <GarageArt material={h.material} object={h.object} size={r === 0 ? 72 : 80} />
            <Text style={{ textAlign: "center", fontSize: 14, fontWeight: "700", lineHeight: 20, color: stage.onNight }}><L>{h.word}</L></Text>
            {line ? <Text style={{ textAlign: "center", fontSize: 12, lineHeight: 16, color: stage.softOnNight }}>{line}</Text> : null}
          </Pressable>;
        })}
      </View>
    ))}
  </View>;
}
