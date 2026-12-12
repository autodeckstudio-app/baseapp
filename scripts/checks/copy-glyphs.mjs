// Product copy has no emoji, arrows or em dashes (the site has its own guard).
import { productSources, read } from "./lib.mjs";
const GLYPH = /[—←-⇿‹›«»✓✔✕✖✗★☆✎\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
export default {
  name: "copy-glyphs",
  rule: "No emoji, arrow, check, star or em dash characters in app copy. Use words or the shared icon set.",
  run() {
    const out = [];
    for (const p of productSources().filter((f) => /^apps\/(customer|studio|admin)\//.test(f) || /^packages\/(ui|core)\//.test(f))) {
      const lines = read(p).split("\n");
      lines.forEach((line, i) => {
        const code = line.replace(/\/\/.*$/, "").replace(/\/\*.*?\*\//g, "");
        if (/^\s*\*/.test(line)) return;
        const m = code.match(GLYPH);
        if (m) out.push(`${p}:${m[0]}`);
      });
    }
    return out;
  },
};
