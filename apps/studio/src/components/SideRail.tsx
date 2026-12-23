import { useLang } from "../lib/language";
import { Pressable, View, Text } from "react-native";
import { colors, isNightPalette } from "@autodeck/ui";
import { Icon } from "@autodeck/ui/native";
import { railActive } from "../lib/rail-active";

type Route = { key: string; name: string };
type Props = {
  state: { index: number; routes: Route[] };
  navigation: { navigate: (name: string) => void };
};

// Active item is light orange glass with dark orange text (no solid orange block).
const ACTIVE_INK = "#D95A0A";

// Desktop and tablet navigation: the same idea as the admin sidebar. Daily pages big,
// the rest quieter, one glass active pill. Phones keep the bottom bar.
const MAIN: { name: string; label: string; icon: "home" | "bay" | "plus" | "search" | "profile" }[] = [
  { name: "index", label: "Today", icon: "home" },
  { name: "bays", label: "Bays", icon: "bay" },
  { name: "walkin", label: "New car", icon: "plus" },
  { name: "lookup", label: "Find", icon: "search" },
  { name: "account", label: "Me", icon: "profile" },
];
const MORE: { name: string; label: string }[] = [
  { name: "expected", label: "Cars coming in" },
  { name: "estimates", label: "Estimates" },
  { name: "service-quotes", label: "Cars waiting for a price" },
  { name: "pickups", label: "Pickup and drop" },
  { name: "store-orders", label: "Store orders" },
];

export function SideRail({ state, navigation }: Props) {
  const { t } = useLang();
  const active = railActive(state.routes[state.index]?.name);
  const item = (name: string, label: string, big: boolean, icon?: (typeof MAIN)[number]["icon"]) => {
    const on = active === name;
    return (
      <Pressable
        key={name}
        accessibilityRole="button"
        accessibilityLabel={t(label)}
        onPress={() => navigation.navigate(name)}
        style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: big ? 48 : 38, paddingHorizontal: 14, borderRadius: 999, ...(on ? ({ backgroundColor: "#FFF1E6" } as object) : {}) }}
      >
        {icon ? <Icon name={icon} size={20} mono={!on} color={on ? ACTIVE_INK : colors.textPrimary} /> : null}
        <Text style={{ fontSize: big ? 16 : 13, fontWeight: big ? "600" : "500", color: on ? ACTIVE_INK : colors.textPrimary, opacity: big || on ? 1 : 0.82 }}>{t(label)}</Text>
      </Pressable>
    );
  };
  return (
    <View
      style={{ position: "absolute", top: 14, left: 14, bottom: 14, width: 224, borderRadius: 28, paddingVertical: 20, paddingHorizontal: 12, justifyContent: "space-between", zIndex: 20, ...({ backgroundColor: "#FFFFFF", border: "1px solid #E9EBF0", boxShadow: "0 10px 28px rgba(30,34,50,.06)" } as object) }}
    >
      <View style={{ gap: 6 }}>
        <Text style={{ fontSize: 15, fontWeight: "700", letterSpacing: 2, color: colors.textPrimary, paddingHorizontal: 14, marginBottom: 18 }}>AUTODECK</Text>
        {MAIN.map((m) => item(m.name, m.label, true, m.icon))}
      </View>
      <View style={{ gap: 2 }}>{MORE.map((m) => item(m.name, m.label, false))}</View>
    </View>
  );
}
