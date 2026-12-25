// Bottom-nav icons: five clearly different thin-line silhouettes (1.5px), each with a filled variant for the active tab.
import { createElement } from "react";
import { Image, Platform } from "react-native";

import { NAV_ICON_NAMES, navIconMarkup, type NavIconName } from "@autodeck/ui/theme";
export { navIconMarkup, type NavIconName } from "@autodeck/ui/theme";

export function NavIcon({ name, color, size = 26, filled = false, cut }: { name: NavIconName; color: string; size?: number; filled?: boolean; cut: string }) {
  const svg = navIconMarkup(name, color, size, filled, cut);
  if (Platform.OS === "web") {
    return createElement("span", { "aria-hidden": true, style: { display: "block", width: size, height: size, lineHeight: 0 }, dangerouslySetInnerHTML: { __html: svg } });
  }
  return <Image accessibilityElementsHidden source={{ uri: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}` }} style={{ width: size, height: size }} />;
}

/** Map any older icon name onto the one thin-line set, so every screen draws icons the same way. */
export function navIconFor(name: string): NavIconName {
  const known = NAV_ICON_NAMES;
  if (known.includes(name as NavIconName)) return name as NavIconName;
  if (name === "car") return "garage";
  if (name === "wrench") return "tools";
  if (name === "shield") return "ceramic";
  if (name === "calendar") return "bookings";
  if (name === "membership") return "club";
  if (name === "phone") return "call";
  if (name === "user" || name === "users") return "profile";
  return "check";
}
