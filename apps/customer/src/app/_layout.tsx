import "../lib/boot-theme";
import "../lib/webAlert";
// Before the router and the sign-in guard read the address: keeps a gift link code and takes it out of the URL.
import "../lib/gift-link";
import "../lib/friend-code";
// Same place: remembers the car picked on autodeck.in.
import "../lib/car-from-site";
import { useEffect, useState } from "react";
import { View, Platform, Pressable } from "react-native";
import { groundFor, groundImageFor } from "../lib/ground";
import { setSurfaceMode, glassSurface } from "../lib/glass";
import { Stack } from "expo-router";
import { stage } from "@autodeck/ui/tokens";
import { StatusBar } from "expo-status-bar";
import { httpsCallable } from "firebase/functions";
import type { CarAddition } from "@autodeck/core";
import { connectCarList } from "@autodeck/ui/car-list";
import { functions } from "../lib/firebase";
import { installTouch, registerOfflineShell } from "@autodeck/ui/web";
import { AutoExperienceThemeProvider, useExperienceTheme, installWebFonts } from "@autodeck/ui/native";
import { CustomerAuthProvider, useAuth } from "../hooks/useAuth";
import { NavigationGuard } from "../ui/NavigationGuard";
import { onForegroundPush, syncPushRegistration } from "../lib/push";
import { installWebVitals } from "../lib/web-vitals";
import { T } from "../ui/kit";
import { ConnectionBanner } from "../ui/ConnectionBanner";
import { OfflineSavedCopy } from "../ui/saved-copy";
import { ContractUpdateBanner } from "../ui/ContractUpdateBanner";
import { NativeUpdateGate } from "../ui/NativeUpdateGate";
import { CustomerSessionBoundary } from "../ui/CustomerSessionBoundary";
import { ErrorBoundary } from "../ui/ErrorBoundary";

installWebFonts();
installTouch();
connectCarList(async () => (await httpsCallable<unknown, { added: CarAddition[] }>(functions, "getCarList", { timeout: 15000 })({})).data.added);

// Direct process.env reads only: Expo's web export inlines each access, so a
// production export folds this to null and the strip can never render there.
const LOCAL_TEST_NOTICE: string | null =
  process.env["EXPO_PUBLIC_USE_FIREBASE_EMULATOR"] === "true" || process.env["USE_FIREBASE_EMULATOR"] === "true"
    ? (process.env["EXPO_PUBLIC_SERVICE_MENU_REVIEW"] === "true" ? "Local preview. Fictional account; confirmed menu prices. Not live." : "Local test build. Emulator data; sample content and prices.")
    : null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const bodyDoc = (globalThis as any).document;

// Web push: once signed in, silently re-register this device's token when
// permission was granted earlier, and show foreground pushes as an in-app
// banner (FCM shows no system notification while the tab is focused).
function PushBridge() {
  const auth = useAuth();
  const [banner, setBanner] = useState<{ title: string; body: string } | null>(null);

  useEffect(() => {
    if (auth.status !== "ready") return undefined;
    void syncPushRegistration().catch(()=>undefined);
    return onForegroundPush((title, body) => setBanner({ title, body }));
  }, [auth.status]);

  useEffect(() => {
    if (!banner) return undefined;
    const t = setTimeout(() => setBanner(null), 8000);
    return () => clearTimeout(t);
  }, [banner]);

  if (!banner) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${banner.title}. Dismiss`}
      onPress={() => setBanner(null)}
      style={{ position: "absolute", top: 16, left: 16, right: 16, maxWidth: 460, alignSelf: "center", zIndex: 60, backgroundColor: glassSurface.backgroundColor, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: "rgba(236,134,56,0.45)", gap: 2 }}
    >
      <T role="bodyStrong">{banner.title}</T>
      {banner.body ? <T role="caption" tone="secondary">{banner.body}</T> : null}
    </Pressable>
  );
}

function ThemedRoot() {
  const { name } = useExperienceTheme();
  useEffect(() => {
    installWebVitals();
    if (!__DEV__) void registerOfflineShell();
  }, []);
  setSurfaceMode(name);
  const GROUND_COLOR = groundFor(name);
  const COALMINE = groundImageFor(name);
  useEffect(() => {
    if (Platform.OS !== "web" || !bodyDoc) return;
    bodyDoc.body.style.backgroundColor = GROUND_COLOR;
    bodyDoc.documentElement.style.backgroundColor = GROUND_COLOR;
    bodyDoc.documentElement.style.colorScheme = name === "night" ? "dark" : "light";
    if (!bodyDoc.getElementById("ad-ground-fix")) {
      // React Navigation paints its light default theme behind every scene on web; let the root ground show through.
      const st = bodyDoc.createElement("style");
      st.id = "ad-ground-fix";
      st.textContent = '#root div[style*="rgb(242, 242, 242)"], #root div[style*="rgb(1, 1, 1)"] { background-color: transparent !important; }';
      bodyDoc.head.appendChild(st);
    }
    const meta = bodyDoc.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", stage.night);
  }, [name, GROUND_COLOR]);
  return (
    <View style={{ flex: 1, backgroundColor: GROUND_COLOR, ...(Platform.OS === "web" ? ({ backgroundImage: COALMINE } as object) : null) }}>
      <StatusBar style="light" />
      {LOCAL_TEST_NOTICE ? (
        <View style={{ backgroundColor: "#FFF3D6", borderBottomWidth: 1, borderColor: "rgba(151,99,18,0.4)", paddingVertical: 5, paddingHorizontal: 12, alignItems: "center" }}>
          <T role="label" tone="primary" style={{ color: "#6B4A08", fontWeight: "600" }}>{LOCAL_TEST_NOTICE}</T>
        </View>
      ) : null}
      <ConnectionBanner />
      <ContractUpdateBanner />
      <NativeUpdateGate><OfflineSavedCopy><CustomerSessionBoundary><ErrorBoundary>
      <NavigationGuard key={name}>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "transparent" }, animation: "fade", animationDuration: 250 }}>
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(tabs)" />
        </Stack>
      </NavigationGuard>
      </ErrorBoundary>
      <PushBridge /></CustomerSessionBoundary></OfflineSavedCopy></NativeUpdateGate>
    </View>
  );
}

export default function RootLayout() {
  return (
    <AutoExperienceThemeProvider>
      <CustomerAuthProvider><ThemedRoot /></CustomerAuthProvider>
    </AutoExperienceThemeProvider>
  );
}
