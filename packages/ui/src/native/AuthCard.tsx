import{material}from"../theme/material.js";
import{BlurView}from"expo-blur";
import{useReduceTransparency}from"./LiquidGlass.js";
import type { ReactNode } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { AUTH } from "../theme/auth.js";
import { createElement } from "react";
import { Logo } from "./Logo.js";

const LIGHT = { canvas: "#ECEBF8", card: "#FFFFFF", edge: "rgba(29,27,38,0.08)", role: "#9C4108", title: "#1D1B26", copy: "#4A4655", error: "#B93838" } as const;
/** The staff sign-in card for native builds. The web apps use the scenes in web/sign-in-scenes. */
export function AuthCard({ role, title, copy, children, error }: { role: string; title: string; copy: string; children: ReactNode; error?: string | null }) {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 20, backgroundColor: LIGHT.canvas }}>
      <View style={{ width: "100%", maxWidth: 420, alignItems: "center", gap: 18 }}>
        <Logo onDark={false} variant="stacked" height={84} />
        <View style={{ width: "100%", borderRadius: 32, padding: 24, gap: 14, alignItems: "center", backgroundColor: LIGHT.card, borderWidth: 1, borderColor: LIGHT.edge }}>
          <Text style={{ color: LIGHT.role, fontSize: 14, fontWeight: "600" }}>{role}</Text>
          <Text accessibilityRole="header" style={{ color: LIGHT.title, fontFamily: "Montserrat, Inter, sans-serif", fontSize: 26, fontWeight: "700", textAlign: "center" }}>{title}</Text>
          <Text style={{ color: LIGHT.copy, fontSize: 15, lineHeight: 22, textAlign: "center" }}>{copy}</Text>
          <View style={{ width: "100%", gap: 10, marginTop: 6 }}>{children}</View>
          {error ? <Text accessibilityRole="alert" style={{ color: LIGHT.error, fontSize: 13, textAlign: "center" }}>{error}</Text> : null}
        </View>
      </View>
    </View>
  );
}

/** Solid ink button for sign-in cards on a light surface (the customer app). */
export const AUTH_BUTTON_ON_LIGHT = { fallback: "#16181D", edge: "#16181D", ink: "#FFFFFF", web: { boxShadow: "0 6px 16px rgba(22,24,29,0.18)" } } as const;

/** Orange pill used on the web sign-in pages. */
export const AUTH_BUTTON_ACCENT = { fallback: "#EC8638", edge: "#EC8638", ink: "#1A1410", web: { boxShadow: "0 10px 22px rgba(236,134,56,0.26)" } } as const;

/**
 * The sign-in button. On the dark staff cards it is a glass control; on a
 * light card (surface="light") it is solid ink, so it never reads as disabled.
 */
export function AuthButton({ label, onPress, busy, disabled, testID, surface = "dark", accent = false, dark: _darkProp = true, soft: _soft = false }: { surface?: "dark" | "light"; accent?: boolean; dark?: boolean; soft?: boolean; label: string; onPress: () => void; busy?: boolean; disabled?: boolean; testID?: string }) {
  const reduce=useReduceTransparency();
  const glass=material("night","control",{disabled:!!busy||!!disabled,reduce});
  const onLight=surface==="light";
  const look=accent?AUTH_BUTTON_ACCENT:onLight?AUTH_BUTTON_ON_LIGHT:glass;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={busy || disabled}
      onPress={onPress}
      accessibilityState={{disabled:!!busy||!!disabled,busy:!!busy}}
      style={({ pressed }) => ({ minHeight:44,height:accent?56:AUTH.buttonHeight,borderRadius:accent?28:AUTH.buttonRadius,backgroundColor:Platform.OS==="ios"&&!reduce&&!onLight?"transparent":look.fallback,borderWidth:1,borderColor:look.edge,overflow:"hidden",flexDirection:"row",alignItems:"center",justifyContent:"center",opacity:busy||disabled?.64:1,transform:pressed?[{scale:.98}]:[],...(Platform.OS==="web"?look.web as object:{}) })}
    >
      {Platform.OS==="ios"&&!reduce&&!onLight?<BlurView pointerEvents="none" intensity={55} tint="dark" style={{position:"absolute",top:0,right:0,bottom:0,left:0}}/>:null}
      {Platform.OS === "web" ? createElement("svg", { width: 18, height: 18, viewBox: "0 0 48 48", "aria-hidden": true, style: { marginRight: 10 }, dangerouslySetInnerHTML: { __html: G } }) : null}
      <Text numberOfLines={1} style={{ textAlign:"center",color:look.ink, fontSize: 16, fontWeight: "600" }}>{busy ? "Please wait..." : label}</Text>
    </Pressable>
  );
}

const G = '<path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>';
