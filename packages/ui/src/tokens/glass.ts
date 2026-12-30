// One glass for everything that lies over a page: the bars, the strip with the main button, sheets and pop-ups
// (owner, 30 Dec 2026). Nearly solid, so words stay readable and a slow phone has little to blend.
export const paneGlass = {
  light: { fill: "rgba(248,250,252,.92)", edge: "rgba(195,202,212,.6)" },
  dark: { fill: "rgba(24,27,32,.92)", edge: "rgba(255,255,255,.16)" },
  blur: "blur(16px) saturate(170%)",
} as const;
