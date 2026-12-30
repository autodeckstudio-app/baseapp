// "Show it off": the car alone in the studio, full screen, with one button to send the picture.
// The picture carries the car's name and AutoDeck only. The number plate is never on it.
import { createElement, useEffect, useState } from "react";
import { Image, Modal, Platform, Text, View } from "react-native";
import type { CarLook } from "@autodeck/core";
import { stage, stageHeading } from "@autodeck/ui/tokens";
import wordmark from "../../assets/brand/wordmark-dark.png";
import { carShot } from "../lib/car-shots";
import { CutScene, useCut, type CarCut } from "./car-cut";
import { carPicture, sendPicture } from "../lib/car-picture";
import { StagePill, StageWord } from "./stage";

const web = Platform.OS === "web";
/** The whole car stays in the frame; the floor under it falls off into the dark. */
const FADE = "linear-gradient(black 78%, transparent)";

export function ShowOff({ visible, look, cut, name, onClose }: { visible: boolean; look: CarLook; /** A real photo of it, see carCut. */ cut?: CarCut | null | undefined; name: string; onClose: () => void }) {
  const [note, setNote] = useState<string | null>(null);
  // Made before the button is pressed: phones only open their share sheet straight from a press.
  const [file, setFile] = useState<File | null>(null);
  const real = useCut(cut), src = real.src ?? carShot(look, "hero");
  useEffect(() => {
    if (!visible || !web || real.waiting) return;
    let on = true;
    setNote(null); setFile(null);
    void carPicture(src, name, typeof wordmark === "string" ? wordmark : (wordmark as unknown as { uri: string }).uri, !!real.src).then((f) => { if (on) setFile(f); }, () => { if (on) setNote("The picture could not be made. Close this and try again."); });
    return () => { on = false; };
  }, [visible, src, name, real.waiting]);
  if (!visible) return null;
  return <Modal visible transparent={false} animationType="fade" onRequestClose={onClose}>
    <View testID="show-off" accessibilityViewIsModal style={{ flex: 1, backgroundColor: stage.black, overflow: "hidden" }}>
      {web && (real.src || real.waiting) ? createElement("div", { role: "img", "aria-label": `${name} in the AutoDeck studio`, style: { position: "absolute", top: "7%", left: "50%", transform: "translateX(-50%)", width: "min(100%, 75vh)", aspectRatio: "3 / 4", maskImage: FADE, WebkitMaskImage: FADE } }, <CutScene src={real.src} />) : web ? createElement("img", { src, alt: `${name} in the AutoDeck studio`, style: { position: "absolute", top: 0, left: "50%", transform: "translateX(-50%)", width: "min(100%, 75vh)", aspectRatio: "3 / 4", objectFit: "cover", maskImage: FADE, WebkitMaskImage: FADE } }) : null}
      <View style={{ marginTop: "auto", alignItems: "center", gap: 10, paddingHorizontal: 20, paddingBottom: 36 }}>
        <Text accessibilityRole="header" style={{ ...stageHeading, fontSize: 24, lineHeight: 30, textAlign: "center", color: stage.onNight } as never}>{name}</Text>
        <Image accessibilityLabel="AutoDeck" source={wordmark} resizeMode="contain" style={{ width: 118, height: 17 }} />
        {note ? <Text accessibilityLiveRegion="polite" style={{ fontSize: 13, lineHeight: 18, textAlign: "center", color: stage.softOnNight }}>{note}</Text> : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14, marginTop: 6 }}>
          {web ? <StagePill testID="show-off-share" label={file || note ? "Share" : "One moment"} disabled={!file} onPress={() => { if (file) void sendPicture(file, name).then((r) => setNote(r === "saved" ? "Saved to your phone" : null), () => setNote("The picture could not be sent. Please try again.")); }} /> : null}
          <StageWord label="Close" onPress={onClose} />
        </View>
      </View>
    </View>
  </Modal>;
}
