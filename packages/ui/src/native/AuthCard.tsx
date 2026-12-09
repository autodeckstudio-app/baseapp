import{material}from"../theme/material.js";
import{BlurView}from"expo-blur";
import{useReduceTransparency}from"./LiquidGlass.js";
import type { ReactNode } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { AUTH, AUTH_FOOTNOTE } from "../theme/auth.js";
import { createElement } from "react";
import { Logo } from "./Logo.js";
import { AnimatedWordmark, LoginIntro } from "../web/LoginIntro.js";
import { LoginCar, LOGIN_CAR_CREDIT } from "../web/LoginCar.js";

/** The one sign-in layout for every AutoDeck app: static studio photo, logo, one card. Same in day and night; only role, title and copy differ. */
export const AUTH_PHOTO_GROUND = "linear-gradient(180deg, rgba(5,5,6,0.55) 0%, rgba(5,5,6,0.92) 100%), url(/hero-studio.jpg)";
/**
 * Light sign-in for the staff apps, which are light-only (brand rule: website
 * dark, customer app day/night, Studio and Admin light). Same layout as the
 * customer app's day sign-in: logo, studio photo panel, one white card.
 */
export const AUTH_LIGHT = { canvas: "#ECEBF8", card: "#FFFFFF", edge: "rgba(29,27,38,0.08)", role: "#9C4108", title: "#1D1B26", copy: "#4A4655", error: "#B93838", foot: "#4A4655", shadow: "0 18px 50px rgba(29,27,38,0.10)" } as const;
export function AuthCard({ role, title, copy, children, error, tone = "dark", car = false }: { role: string; title: string; copy: string; children: ReactNode; error?: string | null; dark?: boolean; tone?: "dark" | "light"; car?: boolean }) {
  const web = Platform.OS === "web";
  const light = tone === "light";
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 20, backgroundColor: light ? (web ? "transparent" : AUTH_LIGHT.canvas) : "#050506", ...(web && !light ? ({ backgroundImage: AUTH_PHOTO_GROUND, backgroundSize: "cover", backgroundPosition: "center", minHeight: "100dvh" } as object) : web ? ({ minHeight: "100dvh" } as object) : {}) }}>
      {web ? <LoginIntro /> : null}
      <View style={{ width: "100%", maxWidth: 420, alignItems: "center", gap: 18 }}>
        {web ? <AnimatedWordmark onDark={!light} height={52} id="adauth" /> : <Logo onDark={!light} variant="stacked" height={84} />}
        {light && web && car ? <LoginCar /> : light && web ? <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: "100%", height: 180, borderRadius: 28, overflow: "hidden", ...({ backgroundImage: "url(/hero-studio.jpg)", backgroundSize: "cover", backgroundPosition: "center" } as object) }} /> : null}
        <View
          style={{
            width: "100%", borderRadius: 32, padding: 24, gap: 14, alignItems: "center",
            backgroundColor: light ? AUTH_LIGHT.card : "rgba(18,18,20,0.55)", borderWidth: 1, borderColor: light ? AUTH_LIGHT.edge : "rgba(255,255,255,0.16)",
            ...(web ? (light ? ({ boxShadow: AUTH_LIGHT.shadow } as object) : ({ backdropFilter: "blur(26px) saturate(140%)", WebkitBackdropFilter: "blur(26px) saturate(140%)", boxShadow: "0 18px 50px rgba(0,0,0,0.5)" } as object)) : {}),
          }}
        >
          <Text style={{ color: light ? AUTH_LIGHT.role : "#F59A45", fontSize: 12, letterSpacing: 1.6, textTransform: "uppercase", fontWeight: "600" }}>{role}</Text>
          <Text accessibilityRole="header" style={{ color: light ? AUTH_LIGHT.title : "#F6F4F1", fontFamily: "Montserrat, Inter, sans-serif", fontSize: 26, fontWeight: "700", textAlign: "center" }}>{title}</Text>
          <Text style={{ color: light ? AUTH_LIGHT.copy : "#CDCBC8", fontSize: 15, lineHeight: 22, textAlign: "center" }}>{copy}</Text>
          <View style={{ width: "100%", gap: 10, marginTop: 6 }}>{children}</View>
          {error ? <Text accessibilityRole="alert" style={{ color: light ? AUTH_LIGHT.error : "#FF8D7A", fontSize: 13, textAlign: "center" }}>{error}</Text> : null}
          <Text style={{ color: light ? AUTH_LIGHT.foot : "#A9A7A4", fontSize: 12, textAlign: "center" }}>{AUTH_FOOTNOTE}</Text>
        </View>
        {car && web ? <Text style={{ color: AUTH_LIGHT.foot, opacity: 0.7, fontSize: 11, textAlign: "center" }}>{LOGIN_CAR_CREDIT}</Text> : null}
      </View>
    </View>
  );
}

/** Solid ink button for sign-in cards on a light surface (the customer app). */
export const AUTH_BUTTON_ON_LIGHT = { fallback: "#16181D", edge: "#16181D", ink: "#FFFFFF", web: { boxShadow: "0 6px 16px rgba(22,24,29,0.18)" } } as const;

/** Orange pill used on the web sign-in pages. */
export const AUTH_BUTTON_ACCENT = { fallback: "#F27A1A", edge: "#F27A1A", ink: "#FFFFFF", web: { boxShadow: "0 10px 22px rgba(242,122,26,0.26)" } } as const;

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
