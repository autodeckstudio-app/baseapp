import { useLang } from "../lib/language";
import { Pressable, View } from "react-native";
import { colors, isNightPalette } from "@autodeck/ui";
import { Icon, Monogram } from "@autodeck/ui/native";
import { railActive } from "../lib/rail-active";

type Route = { key: string; name: string };
type Props = {
  state: { index: number; routes: Route[] };
  navigation: { navigate: (name: string) => void };
};

// Active item is light orange glass with dark orange text (no solid orange block).
const ACTIVE_INK = "#D95A0A";

// Desktop and tablet navigation: the same four places as the bottom bar on a phone, icons only.
const MAIN: { name: string; label: string; icon: "monogram" | "floor" | "find" | "me" }[] = [
  { name: "index", label: "Today", icon: "monogram" },
  { name: "bays", label: "Floor", icon: "floor" },
  { name: "lookup", label: "Find", icon: "find" },
  { name: "account", label: "Me", icon: "me" },
];

export function SideRail({ state, navigation }: Props) {
  const { t } = useLang();
  const active = railActive(state.routes[state.index]?.name);
  const item = (name: string, label: string, icon: (typeof MAIN)[number]["icon"]) => {
    const on = active === name;
    return (
      <Pressable
        key={name}
        accessibilityRole="button"
        accessibilityLabel={t(label)}
        onPress={() => navigation.navigate(name)}
        accessibilityState={{ selected: on }}
        {...({ title: t(label) } as object)}
        style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: 24, ...(on ? ({ backgroundColor: "#FFF1E6" } as object) : {}) }}
      >
        {icon === "monogram" ? <Monogram ink={colors.textPrimary} /> : <Icon name={icon} size={22} color={on ? ACTIVE_INK : colors.textPrimary} />}
      </Pressable>
    );
  };
  return (
    <View
      style={{ position: "absolute", top: 0, left: 20, bottom: 0, justifyContent: "center", zIndex: 20 }}
      pointerEvents="box-none"
    >
      <View style={{ gap: 8, padding: 8, borderRadius: 32, ...({ backgroundColor: "rgba(252,253,254,.78)", backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)", border: "1px solid #E1E5EB", boxShadow: "0 14px 30px -14px rgba(43,51,66,.28)" } as object) }}>
        {MAIN.map((m) => item(m.name, m.label, m.icon))}
      </View>
    </View>
  );
}
