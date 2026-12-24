import { Stack } from "expo-router";
import { STORE_RELEASE_ENABLED } from "../../../lib/release-gates";
import { Notice, Screen } from "../../../ui/kit";
import { ObjectHeader } from "../../../ui/ObjectHeader";

export default function Layout() {
  if (!STORE_RELEASE_ENABLED) {
    return <Screen appBar="Store" header={<ObjectHeader object="gift" title="Store" />}><Notice title="Store not open yet" /></Screen>;
  }
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "transparent" }, animation: "fade", animationDuration: 180 }} />;
}
