// One sheet that rises from the bottom, for a short choice or a few details. Closes on Close, on the dark area, on Escape and when it is dragged down.
import { createElement, useEffect, useRef, useState, type ReactNode } from "react";
import { Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { floor } from "@autodeck/ui/tokens";
import { glassPane } from "@autodeck/ui/native";
import { installFloorMotion } from "./floor-motion";
import { dragDown } from "@autodeck/ui/web";
import { heading, mark } from "./floor-kit";

installFloorMotion();
const OFF_MS = 200;

export function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children?: ReactNode }) {
  const [shown, setShown] = useState(open);
  // What was on the sheet stays on it while it slides away.
  const kept = useRef({ title, children });
  if (open) kept.current = { title, children };
  useEffect(() => {
    if (open) { setShown(true); return undefined; }
    const t = setTimeout(() => setShown(false), OFF_MS);
    return () => clearTimeout(t);
  }, [open]);
  if (!open && !shown) return null;
  const off = open ? "" : "-off";
  const layer = (name: string, style: object, inside: ReactNode) => Platform.OS === "web" ? createElement("div", { className: `${name}${off}`, style, ...(name === "ad-sheet" ? { ref: dragDown } : {}) }, inside) : <View style={style}>{inside}</View>;
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      {/* While it slides away nothing on it can be tapped. */}
      <View pointerEvents={open ? "auto" : "none"} style={{ flex: 1, justifyContent: "flex-end", alignItems: "center" }}>
        {layer("ad-veil", { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }, <Pressable accessibilityLabel="Close" focusable={false} onPress={onClose} style={{ width: "100%", height: "100%", backgroundColor: "rgba(26,29,35,.5)" }} />)}
        {layer("ad-sheet", { width: "100%", maxWidth: 520, maxHeight: "92%", display: "flex", flexDirection: "column" }, (
          <View accessibilityViewIsModal accessibilityLabel={kept.current.title} style={{ flexShrink: 1, borderTopLeftRadius: 24, borderTopRightRadius: 24, ...glassPane(), borderBottomWidth: 0, overflow: "hidden" }}>
            <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 32, gap: 16 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <Text accessibilityRole="header" numberOfLines={2} style={{ ...heading(16), flex: 1 }}>{kept.current.title}</Text>
                <Pressable {...mark("close")} accessibilityRole="button" onPress={onClose} style={{ minHeight: 44, minWidth: 44, justifyContent: "center", alignItems: "flex-end" }}><Text style={{ fontSize: 14, fontWeight: "600", color: floor.soft }}>Close</Text></Pressable>
              </View>
              {kept.current.children}
            </ScrollView>
          </View>
        ))}
      </View>
    </Modal>
  );
}
