// Prices has two lists: cars waiting for a price, and prices already sent. The switch swaps the page, so Back still leaves both.
import { useRouter } from "expo-router";
import { View } from "react-native";
import { Segment } from "./floor-kit";

const PAGES = [{ id: "/(tabs)/service-quotes", label: "To price" }, { id: "/(tabs)/estimates", label: "Sent" }] as const;
type Page = (typeof PAGES)[number]["id"];

export function PricesSwitch({ page }: { page: Page }) {
  const router = useRouter();
  return <View style={{ marginTop: 16 }}><Segment<Page> tabs label="Which prices to show" value={page} options={[...PAGES]} onChange={(to) => { if (to !== page) router.replace(to as never); }} /></View>;
}
