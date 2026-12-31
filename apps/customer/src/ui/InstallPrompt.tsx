// Compact, non-blocking entry on Home and You. Help stays available on You after Home is snoozed.
import { useEffect, useState } from "react";
import { Platform, Text, View } from "react-native";
import { useExperienceTheme } from "@autodeck/ui/native";
import { useAuth } from "../hooks/useAuth";
import { installMode, requestInstall, snoozeInstall, subscribeInstall, type InstallMode } from "../lib/pwa-install";
import { Button } from "./kit";

export function InstallPrompt({ home = false }: { home?: boolean }) {
  const [mode, setMode] = useState<InstallMode | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const signedIn = useAuth().status === "ready";
  const { colors } = useExperienceTheme();

  useEffect(() => {
    if (Platform.OS !== "web" || !signedIn) return;
    const devMockPreview = __DEV__ && /[?&]mock=1/.test((globalThis as { window?: { location?: { search?: string } } }).window?.location?.search ?? "");
    if (devMockPreview) return;
    const refresh = () => setMode(installMode(home));
    const stop = subscribeInstall(refresh);
    refresh();
    return stop;
  }, [signedIn, home]);

  if (!signedIn || !mode || hidden) return null;
  const close = () => { snoozeInstall(); if (!home) setHidden(true); };
  const install = async () => {
    if (mode !== "prompt") { setExpanded(true); return; }
    if (busy) return;
    setBusy(true);
    const accepted = await requestInstall();
    setBusy(false);
    if (accepted) close();
    else setExpanded(true);
  };
  const instructions = mode === "ios" ? [
    "In Safari, tap Share, then Add to Home Screen.",
    "If you see Open as Web App, turn it on, then tap Add.",
    "Open AutoDeck from the new Home Screen icon. If an old icon opens Safari, remove it and add again.",
  ] : mode === "in-app" ? [
    "Use the browser menu to open this page in Safari (iPhone) or Chrome (Android).",
    "Then add AutoDeck to your Home Screen from that browser.",
  ] : [
    "Open Chrome’s menu, then choose Install app or Add to Home screen.",
    "Choose Install if offered, then open AutoDeck from the new icon.",
  ];

  return (
    <View testID={home ? "install-home" : "install-profile"} style={{ width: "100%", padding: 16, gap: 8, borderRadius: 24, backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.borderSubtle }}>
      <Text style={{ color: colors.textPrimary, fontSize: 14, lineHeight: 20, fontWeight: "700" }}>Keep AutoDeck on your Home Screen</Text>
      <Text style={{ color: colors.textSecondary, fontSize: 14, lineHeight: 20 }}>Open it directly, without the browser bars.</Text>
      {expanded ? <View style={{ gap: 8 }}>
        {instructions.map((line) => <Text key={line} style={{ color: colors.textSecondary, fontSize: 14, lineHeight: 20 }}>{line}</Text>)}
        <Button kind="quiet" label="Got it" onPress={close} />
      </View> : <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <Button label={mode === "in-app" ? "How to open in a browser" : mode === "prompt" ? "Install app" : "How to install"} onPress={() => void install()} disabled={busy} />
        <Button kind="quiet" label="Not now" onPress={close} />
      </View>}
    </View>
  );
}
