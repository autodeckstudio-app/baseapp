import { Stack } from "expo-router";
import { STORE_RELEASE_ENABLED } from "../../../lib/release-gates";
import { Notice, PageHeader, Screen } from "../../../ui/kit";

export default function Layout() {
  if (!STORE_RELEASE_ENABLED) {
    return <Screen appBar="Store" header={<PageHeader title="Store" />}><Notice title="Store not open yet" /></Screen>;
  }
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "transparent" }, animation: "fade", animationDuration: 180 }} />;
}
