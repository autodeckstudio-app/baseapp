import { createElement } from "react";
import { Platform, View } from "react-native";

/** A progress ring. value null draws the empty track with a shield, as the design shows for "not protected". */
export function HomeRing({ value, color, track, size = 56, stroke = 6, shield = false, label, ink, muted }: { ink: string; muted: string; value: number | null; color: string; track: string; size?: number; stroke?: number; shield?: boolean; label?: string }) {
  const r = (size - stroke) / 2 - 1;
  const c = 2 * Math.PI * r;
  const off = value === null ? c : c * (1 - Math.max(0, Math.min(1, value)));
  const mid = size / 2;
  const shieldPath = `M${mid} ${mid - 10}l9 3.5v6c0 5-3.8 9.3-9 10.5-5.2-1.2-9-5.5-9-10.5v-6z`;
  if (Platform.OS === "web") {
    const svg = `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${mid}" cy="${mid}" r="${r}" fill="none" stroke="${track}" stroke-width="${stroke}"/>${value !== null ? `<circle cx="${mid}" cy="${mid}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 ${mid} ${mid})"/>` : ""}${shield ? `<path d="${shieldPath}" fill="none" stroke="${muted}" stroke-width="2"/>` : ""}${label ? `<text x="${mid}" y="${mid + 8}" text-anchor="middle" font-size="${Math.round(size / 3.8)}" font-weight="700" fill="${ink}">${label}</text>` : ""}</svg>`;
    return createElement("span", { "aria-hidden": true, style: { display: "block", width: size, height: size, lineHeight: 0 }, dangerouslySetInnerHTML: { __html: svg } });
  }
  return <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: stroke, borderColor: value === null ? track : color }} />;
}
