// One AutoDeck orange (#EC8638) everywhere (consistency audit, 15 Dec 2026). Older oranges must not come back.
import { productSources, read, trackedFiles } from "./lib.mjs";
const OLD = /#(E8742A|F27A1A|F08A45)\b|rgba\(\s*(232,\s*116,\s*42|242,\s*122,\s*26)\s*,/i;
export default {
  name: "one-orange",
  rule: "Use the one orange #EC8638 (rgba(236,134,56,a)); #E8742A, #F27A1A and #F08A45 are retired.",
  run() {
    const files = [...productSources(), ...trackedFiles().filter((p) => /\.(css|html)$/.test(p))].filter((p) => /^(apps|packages)\//.test(p) && !/\/(\.next|dist|node_modules)\//.test(p));
    return files.filter((p) => OLD.test(read(p))).map((p) => `old orange in ${p}`);
  },
};
