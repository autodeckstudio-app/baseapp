// The five kinds of care, each as the material it is about, with its lowest real price.
import { View } from "react-native";
import { MaterialTile, type Material } from "./floor";
import type { FloatingObjectName } from "./FloatingObject";

type Priced = { category: string; price: string };
/** The approved order. `label` is the full name read out by screen readers. */
const HOMES: Array<{ key: string; label: string; word: string; cats: string[]; object: FloatingObjectName; material: Material }> = [
  { key: "washing", label: "Wash & care", word: "Wash", cats: ["washing"], object: "wash", material: "water" },
  { key: "paint", label: "Protection", word: "Protect", cats: ["ppf", "ceramic"], object: "ceramic", material: "lacquer" },
  { key: "detailing", label: "Detailing", word: "Detail", cats: ["coating"], object: "surface", material: "foam" },
  { key: "garage", label: "Garage", word: "Repair", cats: ["garage", "inspection", "other"], object: "tools", material: "steel" },
  { key: "modifications", label: "Modifications", word: "Modifications", cats: ["modifications", "tinting"], object: "layers", material: "film" },
];
const rupeeValue = (s: string) => { const n = Number(s.replace(/[^0-9]/g, "")); return s.includes("\u20b9") && n > 0 ? n : null; };
/** The lowest real price in a home, or null. Quote-only services never set a "from" price. */
export function fromPrice(services: Priced[], cats: string[]): string | null {
  let best: { n: number; text: string } | null = null;
  for (const s of services) { if (!cats.includes(s.category)) continue; const n = rupeeValue(s.price); if (n !== null && (!best || n < best.n)) best = { n, text: s.price.replace(/^From /, "") }; }
  return best ? `from ${best.text}` : null;
}

export function ServiceMaterials({ services, onCategory }: { services: Priced[]; onCategory: (key: string) => void }) {
  return <View testID="home-service-shortcuts" style={{ gap: 8 }}>
    {[HOMES.slice(0, 3), HOMES.slice(3)].map((row, r) => <View key={r} style={{ flexDirection: "row", gap: 8 }}>
      {row.map((h) => <MaterialTile key={h.key} material={h.material} object={h.object} name={h.word} label={h.label} line={fromPrice(services, h.cats) ?? "Price after a look"} wide={r === 1} onPress={() => onCategory(h.key)} />)}
    </View>)}
  </View>;
}
