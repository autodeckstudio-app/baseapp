import type { ReactNode } from "react";
import { Platform, Pressable, Text, View, useWindowDimensions } from "react-native";
import { stage, stageHeading } from "@autodeck/ui/tokens";
import type { CarLook } from "@autodeck/core";
import { carShot } from "../lib/car-shots";
import { useCut, CutCarImage, type CarCut } from "./car-cut";
import { Layer, ScenePhoto, useSideSwipe, type StageAction } from "./stage";
import { NavIcon } from "./NavIcon";
import { L } from "../lib/i18n";

/** Keep the customer's cut-out and the model fallback separate. Never substitute another car. */
export function OwnerCar({ look, cut, side = false }: { look: CarLook; cut?: CarCut | null | undefined; side?: boolean }) {
  const { src, waiting } = useCut(cut);
  if (src || waiting) return <>
    <ScenePhoto src="/owner/court.webp" fade={false} />
    {src && Platform.OS === "web" ? <CutCarImage src={src} ground={82} /> : null}
  </>;
  const photo = look === "creta-white" ? (side ? "/owner/profile.webp" : "/owner/creta.webp") : carShot(look, side ? "side" : "hero");
  return <ScenePhoto src={photo} position="50% 60%" fade={false} />;
}

export function OwnerCover({ testID, bar, gutter, image, title, caption, onSide, onPress, spoken, action, car = false, children }: {
  testID: string; bar?: ReactNode; gutter: number; image: ReactNode; title?: string;
  caption?: string | undefined; onSide?: ((step: 1 | -1) => void) | undefined;
  onPress?: (() => void) | undefined; spoken?: string | undefined; action?: StageAction | null | undefined;
  car?: boolean; children?: ReactNode;
}) {
  const side = useSideSwipe(testID, onSide);
  const { width } = useWindowDimensions();
  const height = car ? Math.min(440, Math.max(314, width * 0.97)) : Math.min(300, Math.max(218, width * 0.68));
  return <View testID={testID} {...side} style={{ alignItems: "center", backgroundColor: stage.night }}>
    <View style={{ height, width: "100%", maxWidth: 600, overflow: "hidden" }}>
      <Layer>{image}</Layer>
      <Layer style={{ background: "linear-gradient(rgba(12,13,14,.72), rgba(12,13,14,.42) 34%, transparent 62%)" }} />
      {onPress ? <Pressable testID="home-car-hero" accessibilityRole="button" accessibilityLabel={spoken} onPress={onPress}
        style={{ position: "absolute", top: "38%", height: "54%", left: 0, right: 0 }} /> : null}
      <View pointerEvents="box-none" style={{ paddingHorizontal: gutter }}>
        {bar}
        <View pointerEvents="box-none" style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <View pointerEvents="none" style={{ flex: 1, gap: 4 }}>
            {caption ? <Text numberOfLines={1} style={{ color: stage.onNight, fontSize: 14, lineHeight: 20 }}>{caption}</Text> : null}
            {title ? <Text accessibilityRole="header" numberOfLines={2} style={{ ...stageHeading, fontSize: 24, lineHeight: 28, color: stage.onNight } as never}>{title}</Text> : null}
          </View>
          {action ? <Pressable accessibilityRole="button" accessibilityLabel={action.label} testID={action.testID} onPress={action.onPress}
            style={{ minHeight: 44, minWidth: 44, borderRadius: 22, paddingHorizontal: 8, alignItems: "center", justifyContent: "center", backgroundColor: stage.panel }}>
            {action.icon ? <NavIcon name={action.icon} size={24} color={stage.ink} cut={stage.field} /> : <Text style={{ color: stage.ink }}><L>{action.label}</L></Text>}
          </Pressable> : null}
        </View>
        {children}
      </View>
    </View>
  </View>;
}

export function OwnerAction({ title, sub, main, other, kicker }: { title: string; sub?: string | null | undefined; main?: StageAction | null | undefined; other?: StageAction | null | undefined; kicker?: string | undefined }) {
  return <View style={{ gap: 8 }}>
    {kicker ? <Text style={{ color: stage.soft, fontWeight: "600", fontSize: 14 }}><L>{kicker}</L></Text> : null}
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
      <View style={{ flexGrow: 1, flexBasis: 144, minWidth: 0, gap: 4 }}>
        <Text accessibilityRole="header" style={{ ...stageHeading, fontSize: 24, lineHeight: 28, color: stage.ink } as never}>{title}</Text>
        {sub ? <Text style={{ fontSize: 14, lineHeight: 20, color: stage.soft }}>{sub}</Text> : null}
      </View>
      {other ? <Pressable accessibilityRole="button" accessibilityLabel={other.label} testID={other.testID} onPress={other.onPress} style={{ minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" }}>
        {other.icon ? <NavIcon name={other.icon} size={24} color={stage.ink} cut={stage.panel} /> : <Text style={{ color: stage.ink }}><L>{other.label}</L></Text>}
      </Pressable> : null}
      {main ? <Pressable accessibilityRole="button" accessibilityLabel={main.label} testID={main.testID} onPress={main.onPress} style={({ pressed }) => ({ backgroundColor: stage.ink, minHeight: 44, minWidth: 44, maxWidth: "100%", paddingHorizontal: main.icon ? 8 : 16, paddingVertical: 8, borderRadius: 24, alignItems: "center", justifyContent: "center", opacity: pressed ? .75 : 1 })}>
        {main.icon ? <NavIcon name={main.icon} size={24} color={stage.onNight} cut={stage.ink} /> : <Text style={{ fontSize: 14, fontWeight: "600", color: stage.onNight }}><L>{main.label}</L></Text>}
      </Pressable> : null}
    </View>
  </View>;
}
