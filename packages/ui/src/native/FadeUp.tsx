import { useEffect, useRef, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, Platform } from "react-native";
import { motion } from "../theme/scale.js";

/** Soft rise-and-fade entrance: 250ms, rises 8px, one ease (consistency audit, 15 Dec 2026). Reduced motion keeps the
 * fade and drops the rise. Keep delays small and stagger only the first few items. */
export function FadeUp({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  const rise = useRef(true);
  useEffect(() => {
    let alive=true;
    const enter = (reduce:boolean) => {if (!alive) return; rise.current = !reduce; Animated.timing(v,{toValue:1,duration:reduce?150:motion.duration.move,delay,easing:Easing.bezier(...motion.easing.ease),useNativeDriver:Platform.OS!=="web"}).start();};
    if (Platform.OS==="web") enter(!!(globalThis as {matchMedia?:(q:string)=>{matches:boolean}}).matchMedia?.("(prefers-reduced-motion: reduce)").matches);
    else void AccessibilityInfo.isReduceMotionEnabled().then(enter);
    return () => {alive=false;v.stopAnimation();};
  }, [v, delay]);
  return <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [rise.current ? 8 : 0, 0] }) }] }}>{children}</Animated.View>;
}
