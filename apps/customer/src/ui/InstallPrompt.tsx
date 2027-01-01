// "AutoDeck on your home screen": one row on Home (until it is closed) and on You (always). See lib/install.ts.
import { useEffect, useState } from "react";
import { Linking, Platform, Pressable, Text, View } from "react-native";
import { stage } from "@autodeck/ui/tokens";
import { useAuth } from "../hooks/useAuth";
import { chromeLink, install, installWay, onInstallChange, type InstallWay } from "../lib/install";
import { NavIcon } from "./NavIcon";
import { Panel, PanelRow } from "./floor";

const KEY = "autodeck.installPrompt";
type LS = { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void };
const store = () => (globalThis as unknown as { localStorage?: LS }).localStorage;
const STEPS: Record<"iphone" | "inside-iphone", string[]> = {
  iphone: ["Tap Share at the bottom of Safari", "Scroll down and tap Add to Home Screen", "Tap Add"],
  "inside-iphone": ["Tap the three dots at the top", "Tap Open in Safari", "Come back to this row there"],
};
const SUB: Record<InstallWay, string> = { offer: "Opens full screen, like an app", iphone: "Opens full screen, like an app", "inside-android": "Open it in Chrome first", "inside-iphone": "Open it in Safari first" };

export function InstallPrompt({ closable = false }: { closable?: boolean }) {
  const signedIn = useAuth().status === "ready", [way, setWay] = useState<InstallWay | null>(null), [steps, setSteps] = useState(false), [closed, setClosed] = useState(true);
  useEffect(() => {
    if (Platform.OS !== "web" || !signedIn) return undefined;
    setClosed(closable && !!store()?.getItem(KEY));
    const look = () => setWay(installWay());
    look();
    return onInstallChange(look);
  }, [signedIn, closable]);
  if (!signedIn || !way || closed) return null;
  const close = () => { store()?.setItem(KEY, "dismissed"); setClosed(true); };
  const go = () => {
    if (way === "offer") void install().then(() => setWay(installWay()));
    else if (way === "inside-android") void Linking.openURL(chromeLink());
    else setSteps((s) => !s);
  };
  const list = way === "iphone" || way === "inside-iphone" ? STEPS[way] : null;
  return <Panel testID="install-app">
    <PanelRow object="garage" title="AutoDeck on your home screen" sub={SUB[way]} word={way === "offer" ? "Install" : way === "inside-android" ? "Open" : steps ? "Close" : "Show me"} onPress={go} />
    {steps && list ? <View style={{ gap: 8, paddingBottom: 16 }}>{list.map((t, i) => <View key={t} style={{ flexDirection: "row", gap: 8 }}>
      <Text style={{ width: 16, fontSize: 14, lineHeight: 20, fontWeight: "600", color: stage.word }}>{i + 1}</Text><Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: stage.ink }}>{t}</Text>
    </View>)}</View> : null}
    {closable ? <Pressable accessibilityRole="button" accessibilityLabel="Not now" onPress={close} style={({ pressed }) => ({ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, opacity: pressed ? 0.6 : 1 })}><NavIcon name="close" size={16} color={stage.soft} cut={stage.panel} /><Text style={{ fontSize: 14, color: stage.soft }}>Not now</Text></Pressable> : null}
  </Panel>;
}
