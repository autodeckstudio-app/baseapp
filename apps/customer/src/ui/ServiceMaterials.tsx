import { Image, Pressable, Text, View } from "react-native";
import { stage } from "@autodeck/ui/tokens";
import { NavIcon } from "./NavIcon";
import { L } from "../lib/i18n";
import { serviceImagery, detailingImage } from "../lib/imagery";
import type { AreaKey } from "../lib/services-area";

type Priced = { area: AreaKey; price: string };
const HOMES = [
  { key: "washing", label: "Wash & care", area: "wash", photo: "washing" },
  { key: "detailing", label: "Detailing", area: "detail", photo: "interior" },
  { key: "paint", label: "Protection", area: "protect", photo: "ceramic" },
  { key: "garage", label: "Repair", area: "repair", photo: "garage" },
  { key: "modifications", label: "Modifications", area: "modifications", photo: "modifications" },
] as const;
const rupeeValue = (s: string) => { const n = Number(s.replace(/[^0-9]/g, "")); return s.includes("\u20b9") && n > 0 ? n : null; };
/** The lowest real price in an area, or null. Quote-only services never set a "from" price. */
export function fromPrice(services: Priced[], area: AreaKey): string | null {
  let best: { n: number; text: string } | null = null;
  for (const s of services) { if (s.area !== area) continue; const n = rupeeValue(s.price); if (n !== null && (!best || n < best.n)) best = { n, text: s.price.replace(/^From /, "") }; }
  return best ? `from ${best.text}` : null;
}

export function ServiceMaterials({ services, onCategory }: { services: Priced[]; onCategory: (key: string, area: AreaKey) => void }) {
  return <View testID="home-service-shortcuts">
    {HOMES.map((h, index) => {
      const line = fromPrice(services, h.area);
      const photo = h.photo === "interior" ? detailingImage : serviceImagery[h.photo];
      return <Pressable key={h.key} testID={`care-${h.key}`} accessibilityRole="button"
        accessibilityLabel={h.label} accessibilityHint={line ?? "View services"}
        onPress={() => onCategory(h.key, h.area)}
        style={({ pressed }) => ({ opacity: pressed ? .64 : 1, flexDirection: "row", alignItems: "center", gap: 16, minHeight: 80 })}>
        <Image source={photo} resizeMode="cover" accessible={false} style={{ width: 80, height: 56, borderRadius: 12, backgroundColor: stage.line }} />
        <View style={{ flex: 1, alignSelf: "stretch", flexDirection: "row", gap: 8, alignItems: "center", borderTopWidth: index ? 1 : 0, borderColor: stage.line }}>
          <View style={{ flex: 1, gap: 4, paddingVertical: 8 }}>
            <Text style={{ fontSize: 16, lineHeight: 20, fontWeight: "600", color: stage.ink }}><L>{h.label}</L></Text>
            {line ? <Text style={{ fontSize: 12, lineHeight: 16, color: stage.soft }}>{line}</Text> : null}
          </View>
          <NavIcon name="proceed" color={stage.ink} cut={stage.panel} size={24} />
        </View>
      </Pressable>;
    })}
  </View>;
}
