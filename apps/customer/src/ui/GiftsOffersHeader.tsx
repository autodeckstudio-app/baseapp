import { useRouter } from "expo-router";
import { View } from "react-native";
import { TabPills } from "./CarOverview";
import { PageScene } from "./PageScene";

/** Gifts and offers are one section with two tabs. Each keeps its own address, so gift links and alerts still open the right one. */
export function GiftsOffersHeader({ value }: { value: "gifts" | "offers" }) {
  const router = useRouter();
  return <View style={{ gap: 16 }}>
    {value === "gifts" ? <PageScene scene="gifts" kicker="Gifts and offers" title="Gift a wash" sub="Sent on WhatsApp to someone you like." /> : <PageScene scene="offers" kicker="Gifts and offers" title="Offers" sub="What the studio has on right now." />}
    <TabPills tabs={[{ key: "gifts", label: "Gifts" }, { key: "offers", label: "Offers" }]} value={value} onChange={(k) => { if (k !== value) router.navigate(k === "gifts" ? "/(tabs)/gifts" : "/(tabs)/offers"); }} />
  </View>;
}
