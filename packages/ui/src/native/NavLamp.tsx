import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Platform, View } from "react-native";

/** Glass of the bottom bar, the same in every app: dark for customers, light for staff. */
export const NAV_BAR = { height: 48, radius: 24, side: 8 } as const;
export function navGlass(dark: boolean): object {
  const fill = dark ? "rgba(24,27,32,0.86)" : "rgba(248,250,252,0.88)";
  return {
    height: NAV_BAR.height, borderRadius: NAV_BAR.radius, borderWidth: 1, borderColor: dark ? "rgba(255,255,255,0.16)" : "rgba(195,202,212,0.6)", backgroundColor: fill,
    shadowColor: "#14161A", shadowOpacity: dark ? 0.35 : 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 8,
    ...(Platform.OS === "web" ? { backdropFilter: "blur(18px) saturate(170%)", WebkitBackdropFilter: "blur(18px) saturate(170%)" } : {}),
  };
}

/** A small studio light over the open tab. It slides to the next tab in 0.24 s; with motion off it just moves. */
export function NavLamp({ index, count, dark }: { index: number; count: number; dark: boolean }) {
  const [width, setWidth] = useState(0);
  const at = useRef(new Animated.Value(index)).current;
  const [reduced, setReduced] = useState(false);
  useEffect(() => { void AccessibilityInfo.isReduceMotionEnabled().then((v) => { setReduced(v); }).catch(() => undefined); }, []);
  useEffect(() => {
    if (Platform.OS === "web" || index < 0) return;
    if (reduced) { at.setValue(index); return; }
    Animated.timing(at, { toValue: index, duration: 240, useNativeDriver: true }).start();
  }, [index, at, reduced]);
  const slot = count ? width / count : 0;
  const lamp = <View style={{ width: 24, height: 3, borderRadius: 2, backgroundColor: "#EC8638" }} />;
  // On the web the browser moves the light by itself, so it stays smooth while the new page is still being built.
  if (Platform.OS === "web") {
    return (
      <View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: NAV_BAR.side, right: NAV_BAR.side }}>
        {index >= 0 && count ? (
          <View testID="nav-lamp" style={{ width: `${100 / count}%`, height: "100%", alignItems: "center", ...({ transform: `translateX(${index * 100}%)`, willChange: "transform", transitionProperty: "transform", transitionDuration: reduced ? "0s" : ".24s", transitionTimingFunction: "cubic-bezier(.3,.7,.2,1)" } as object) }}>
            {lamp}
            <View style={{ width: "100%", maxWidth: 56, flex: 1, ...({ backgroundImage: `linear-gradient(rgba(255,154,74,${dark ? 0.34 : 0.26}), rgba(255,154,74,0) 78%)`, clipPath: "polygon(28% 0, 72% 0, 100% 100%, 0 100%)" } as object) }} />
          </View>
        ) : null}
      </View>
    );
  }
  return (
    <View pointerEvents="none" onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ position: "absolute", top: 0, bottom: 0, left: NAV_BAR.side, right: NAV_BAR.side }}>
      {index >= 0 && slot ? (
        <Animated.View style={{ width: slot, height: "100%", alignItems: "center", transform: [{ translateX: Animated.multiply(at, slot) }] }}>
          {lamp}
        </Animated.View>
      ) : null}
    </View>
  );
}
