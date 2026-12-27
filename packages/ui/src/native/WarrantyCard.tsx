import type { ReactNode } from "react";
import { Platform, Text, View, type ViewStyle } from "react-native";
import { floor } from "../tokens/floor.js";
import { Monogram } from "./Monogram.js";

const SOFT = "rgba(255,255,255,.72)";
// Dark metal with one light across it. The same card in the Team app and in the customer's hand.
const metal = (Platform.OS === "web" ? { backgroundImage: "linear-gradient(115deg, transparent 36%, rgba(255,255,255,.11) 49%, transparent 62%), radial-gradient(120% 90% at 100% 0%, rgba(229,100,15,.26), transparent 60%), linear-gradient(160deg, rgba(255,255,255,.1), transparent 55%)", boxShadow: "0 18px 28px -20px rgba(26,32,43,.6)" } : {}) as ViewStyle;

export interface WarrantyCardProps { type: string; product: string; /** Which part of the car, and the number on the bottle or roll. */ detail?: string; car: string; covered?: string; dates: string; children?: ReactNode; testID?: string }

export function WarrantyCard({ type, product, detail, car, covered, dates, children, testID }: WarrantyCardProps) {
  return (
    <View testID={testID} accessible accessibilityLabel={[type, product, detail, car, covered, dates].filter(Boolean).join(". ")} style={{ width: "100%", maxWidth: 380, minHeight: 204, padding: 18, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,.12)", backgroundColor: floor.ink, justifyContent: "space-between", gap: 22, ...metal }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <Monogram width={30} />
        <Text style={{ fontSize: 13, lineHeight: 18, color: SOFT }}>{type}</Text>
      </View>
      <View style={{ gap: 3 }}>
        <Text style={{ fontSize: 18, lineHeight: 23, fontWeight: "700", letterSpacing: -0.3, color: floor.onInk }}>{product}</Text>
        {detail ? <Text style={{ fontSize: 13, lineHeight: 18, color: SOFT }}>{detail}</Text> : null}
      </View>
      <View style={{ gap: 12 }}>
        {children}
        <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 14 }}>
          <Text style={{ flexShrink: 1, fontSize: 13, lineHeight: 18, color: SOFT }}>{car.split(", ").join("\n")}</Text>
          <View style={{ alignItems: "flex-end", flexShrink: 1 }}>
            {covered ? <Text style={{ textAlign: "right", fontSize: 13, lineHeight: 18, fontWeight: "600", color: floor.onInk }}>{covered}</Text> : null}
            <Text style={{ textAlign: "right", fontSize: 13, lineHeight: 18, color: SOFT }}>{dates}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}
