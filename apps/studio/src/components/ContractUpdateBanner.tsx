import { Platform, Pressable, Text } from "react-native";
import { httpsCallable } from "firebase/functions";
import { colors, useContractGate } from "@autodeck/ui";
import { functions } from "../lib/firebase";

const askBackend = () => httpsCallable(functions, "getBackendInfo")({}).then((r) => r.data);

/** Floor tablets keep a tab open for days: tell staff when the backend needs a newer build. */
export function ContractUpdateBanner() {
  if (!useContractGate(askBackend)) return null;
  const reload = () => { if (Platform.OS === "web") (globalThis as { location?: { reload(): void } }).location?.reload(); };
  return (
    <Pressable accessibilityRole="button" onPress={reload} style={{ position: "absolute", top: 12, left: 12, right: 12, zIndex: 80, borderRadius: 12, padding: 12, backgroundColor: colors.accent }}>
      <Text style={{ color: colors.textOnAccent, fontSize: 15, fontWeight: "700", textAlign: "center" }}>New studio app version. Tap to reload before the next job.</Text>
    </Pressable>
  );
}
