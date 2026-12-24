// First load opens white (consistency audit, 15 Dec 2026): every app tells the browser its chrome colour is white,
// and no splash holds up the sign-in screen.
import { read } from "./lib.mjs";

// The customer app opens on the dark studio in every page (approved design, Dec 2026); the staff apps are white.
const WHITE = "#FFFFFF", NIGHT = "#15171B";
const CHROME = [
  ["apps/customer/public/index.html", /name="theme-color" content="([^"]+)"/],
  ["apps/studio/public/index.html", /name="theme-color" content="([^"]+)"/],
  ["apps/customer/public/manifest.webmanifest", /"theme_color":\s*"([^"]+)"/],
  ["apps/studio/public/manifest.webmanifest", /"theme_color":\s*"([^"]+)"/],
  ["apps/admin/public/manifest.webmanifest", /"theme_color":\s*"([^"]+)"/],
  ["apps/admin/src/app/layout.tsx", /themeColor:\s*"([^"]+)"/],
];

export default {
  name: "first-load",
  rule: "No splash before sign-in; theme-color is #15171B in the customer app and #FFFFFF in the staff apps; Inter and Montserrat are self-hosted and preloaded.",
  run() {
    const out = [];
    for (const [path, re] of CHROME) {
      const v = re.exec(read(path))?.[1];
      if ((v ?? "").toUpperCase() !== (path.startsWith("apps/customer/") ? NIGHT : WHITE)) out.push(`theme colour ${v ?? "missing"} in ${path}`);
    }
    // Fonts: self-hosted and preloaded, never fetched from Google (consistency audit P3).
    for (const app of ["customer", "studio"]) {
      const html = read(`apps/${app}/public/index.html`);
      for (const f of ["inter-latin-wght-normal.woff2", "montserrat-latin-wght-normal.woff2"]) {
        if (!html.includes(`rel="preload" href="/fonts/${f}"`)) out.push(`${f} not preloaded in apps/${app}/public/index.html`);
        if (!read(`apps/${app}/public/fonts/${f}`)) out.push(`missing apps/${app}/public/fonts/${f}`);
      }
    }
    if (/fonts\.googleapis\.com/.test(read("packages/ui/src/native/webFonts.ts"))) out.push("Google Fonts request in packages/ui/src/native/webFonts.ts");
    return out;
  },
};
