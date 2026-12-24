import { Platform, Text, View } from "react-native";
import { stage } from "@autodeck/ui/tokens";
import { useOnline } from "../lib/online";
import { L } from "../lib/i18n";

/** One slim strip above the page while the phone has no internet. It pushes the page down, so it never covers the bar. */
export function ConnectionBanner() {
  if (useOnline()) return null;
  return <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ backgroundColor: stage.noticeBg, paddingHorizontal: 20, paddingBottom: 8, paddingTop: (Platform.OS === "web" ? "calc(8px + env(safe-area-inset-top))" : 8) as number }}>
    <Text style={{ color: stage.noticeInk, fontSize: 13, lineHeight: 18, fontWeight: "600", textAlign: "center" }}><L>No internet. New changes will not save yet.</L></Text>
  </View>;
}
