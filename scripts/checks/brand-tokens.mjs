// Colours and fonts come from the shared brand tokens in packages/ui, not from each surface.
import { productSources, read, trackedFiles } from "./lib.mjs";
const HEX = /#[0-9a-fA-F]{3,8}\b/;
const FONT = /font-?family\s*[:=]\s*["'`]?(?!var\()[A-Za-z]/i;
export default {
  name: "brand-tokens",
  rule: "Use colour and font tokens from @autodeck/ui (packages/ui/src/tokens). No raw hex colours or font names inside apps/.",
  run() {
    const out = [];
    const files = [...productSources(), ...trackedFiles().filter((p) => /\.css$/.test(p))].filter((p) => /^apps\//.test(p) && !/\/public\//.test(p));
    for (const p of files) {
      const src = read(p);
      if (HEX.test(src)) out.push(`hex colour in ${p}`);
      if (FONT.test(src)) out.push(`font name in ${p}`);
    }
    return out;
  },
};
