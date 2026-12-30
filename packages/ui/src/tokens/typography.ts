// Typography scale. Each entry is a plain style object - spreadable directly
// into a React Native StyleSheet. fontSize/lineHeight are in RN's density-
// independent points; a web consumer spreading these into a CSS-in-JS style
// must append "px" to lineHeight (unitless line-height in CSS is a
// font-size multiplier, not an absolute value, unlike React Native).
// Four sizes only (owner, 30 Dec 2026), the same on every screen width: 24 display, 16 heading, 14 body, 12 caption.
export const typography = {
  display: { fontFamily: "Montserrat, 'Noto Sans Gujarati', 'Noto Sans Devanagari', Inter, system-ui, sans-serif", fontSize: 24, fontWeight: "600", lineHeight: 28, letterSpacing: -0.5 },
  heading: { fontFamily: "Montserrat, 'Noto Sans Gujarati', 'Noto Sans Devanagari', Inter, system-ui, sans-serif", fontSize: 16, fontWeight: "600", lineHeight: 20, letterSpacing: -0.3 },
  title: { fontFamily: "Montserrat, 'Noto Sans Gujarati', 'Noto Sans Devanagari', Inter, system-ui, sans-serif", fontSize: 16, fontWeight: "600", lineHeight: 20, letterSpacing: -0.2 },
  body: { fontFamily: "Inter, 'Noto Sans Gujarati', 'Noto Sans Devanagari', system-ui, sans-serif", fontSize: 14, fontWeight: "400", lineHeight: 20 },
  bodyMedium: { fontFamily: "Inter, 'Noto Sans Gujarati', 'Noto Sans Devanagari', system-ui, sans-serif", fontSize: 14, fontWeight: "600", lineHeight: 20 },
  caption: { fontFamily: "Inter, 'Noto Sans Gujarati', 'Noto Sans Devanagari', system-ui, sans-serif", fontSize: 12, fontWeight: "400", lineHeight: 16 },
  captionMedium: { fontFamily: "Inter, 'Noto Sans Gujarati', 'Noto Sans Devanagari', system-ui, sans-serif", fontSize: 12, fontWeight: "600", lineHeight: 16 },
  label: { fontFamily: "Inter, 'Noto Sans Gujarati', 'Noto Sans Devanagari', system-ui, sans-serif", fontSize: 12, fontWeight: "600", lineHeight: 16, letterSpacing: 0.6 },
  price: { fontFamily: "Inter, 'Noto Sans Gujarati', 'Noto Sans Devanagari', system-ui, sans-serif", fontSize: 24, fontWeight: "600", lineHeight: 28 },
  priceSmall: { fontFamily: "Inter, 'Noto Sans Gujarati', 'Noto Sans Devanagari', system-ui, sans-serif", fontSize: 16, fontWeight: "600", lineHeight: 20 },
} as const;

export type TypographyToken = keyof typeof typography;
