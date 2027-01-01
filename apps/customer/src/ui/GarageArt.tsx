import { createElement, useState } from "react";
import { Platform, View } from "react-native";
import { FloatingObject, type FloatingObjectName } from "./FloatingObject";
import type { Material } from "./floor";

/** Use the bundled native object if the requested artwork is unavailable. */
export function GarageArt({ material, object, size }: { material: Material; object: FloatingObjectName; size: number }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (Platform.OS !== "web" || failed === material) return <FloatingObject name={object} size={size} />;
  const wide = material === "film" || material === "steel";
  return <View pointerEvents="none" style={{ width: "100%", height: size, alignItems: "center" }}>
    {createElement("img", {
      src: `/garage/${material}.webp`, alt: "", draggable: false, decoding: "async",
      onError: () => setFailed(material), className: "ad-part",
      style: { width: "100%", maxWidth: size * (wide ? 1.75 : 1.28), height: size, objectFit: "contain", borderRadius: 14 },
    })}
  </View>;
}
