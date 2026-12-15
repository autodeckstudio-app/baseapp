// First load opens white (consistency audit, 15 Dec 2026): the sign-in splash is white with the AD monogram and
// gone within 600ms, and every app tells the browser its chrome colour is white.
import { read } from "./lib.mjs";

const WHITE = "#FFFFFF";
const BUDGET_MS = 600;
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
  rule: "Sign-in splash is white, monogram only, hold + fade at most 600ms; theme-color is #FFFFFF in every app.",
  run() {
    const out = [];
    const intro = read("packages/ui/src/web/LoginIntro.tsx");
    const hold = Number(/SPLASH_HOLD_MS = (\d+)/.exec(intro)?.[1] ?? NaN);
    const fade = Number(/SPLASH_FADE_MS = (\d+)/.exec(intro)?.[1] ?? NaN);
    if (!(hold + fade <= BUDGET_MS)) out.push(`splash longer than ${BUDGET_MS}ms in packages/ui/src/web/LoginIntro.tsx`);
    if (/#0B0B0C|#0B0B0D|#050506/i.test(intro)) out.push("dark splash colour in packages/ui/src/web/LoginIntro.tsx");
    for (const [path, re] of CHROME) {
      const v = re.exec(read(path))?.[1];
      if ((v ?? "").toUpperCase() !== WHITE) out.push(`theme colour ${v ?? "missing"} in ${path}`);
    }
    return out;
  },
};
