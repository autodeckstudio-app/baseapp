import { Platform, Pressable, Text } from "react-native";
import { httpsCallable } from "firebase/functions";
import { colors, useContractGate } from "@autodeck/ui";
import { functions } from "../lib/firebase";

const fetchInfo = () => httpsCallable(functions, "getBackendInfo")({}).then((r) => r.data);

/** Shown when this app build is older than the backend serves. On the web a reload loads the new build. */
export function ContractUpdateBanner() {
  const mustUpdate = useContractGate(fetchInfo);
  if (!mustUpdate) return null;
  const reload = () => { if (Platform.OS === "web") (globalThis as { location?: { reload(): void } }).location?.reload(); };
  return (
    <Pressable accessibilityRole="button" onPress={reload} style={{ position: "absolute", bottom: 16, left: 16, right: 16, maxWidth: 460, alignSelf: "center", zIndex: 80, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: colors.accent }}>
      <Text style={{ color: colors.textOnAccent, fontSize: 14, fontWeight: "700", textAlign: "center" }}>A new version of AutoDeck is ready. Tap to reload.</Text>
    </Pressable>
  );
}
